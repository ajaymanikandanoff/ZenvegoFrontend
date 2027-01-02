import { prisma } from '../config/prisma';
import { env } from '../config/env';
import {
  AndroidLocationHookConfig,
  BreadcrumbPoint,
  FleetMemberSnapshot,
  GeofenceBroadcast,
  IncomingLocationPayload,
  LiveLocationBroadcast,
  LocationIngestResult,
  LocationSource,
  OrderStatus,
  OrderStatusWebhookInput,
  OrderTrackingSnapshot,
  TRACKING_ACTIVE_STATUSES,
  TRACKING_STOP_STATUSES,
  TrackingSessionStatus,
  TrackingStartSignal,
  TrackingStopSignal,
} from '../types/tracking.types';
import {
  GpsJitterFilter,
  estimateEtaSeconds,
  formatDistance,
  formatEta,
  haversineDistanceMeters,
} from './geoUtils';
import { ActiveSessionRuntime, locationStore } from './locationStore';
import { trackingEventBus } from './eventEmitter';

function buildAndroidHookConfig(orderNumber: string): AndroidLocationHookConfig {
  return {
    notificationTitle: `Zenvego Delivery Active (${orderNumber})`,
    notificationBody: 'Sharing live delivery location with customer until dropoff.',
    intervalMs: 2000,
    fastestIntervalMs: env.GPS_RATE_LIMIT_MS,
    smallestDisplacementM: env.GPS_MIN_DISTANCE_METERS,
    maxAccuracyM: env.GPS_MAX_ACCURACY_METERS,
    webOptions: {
      enableHighAccuracy: true,
      maximumAge: 1000,
      timeout: 8000,
    },
  };
}

function buildStartSignal(runtime: ActiveSessionRuntime): TrackingStartSignal {
  return {
    action: 'START',
    sessionId: runtime.sessionId,
    orderId: runtime.orderId,
    orderNumber: runtime.orderNumber,
    orderStatus: runtime.orderStatus,
    pickup: {
      lat: runtime.pickupLat,
      lng: runtime.pickupLng,
      address: runtime.pickupAddress,
      growerName: runtime.growerName,
    },
    dropoff: {
      lat: runtime.dropoffLat,
      lng: runtime.dropoffLng,
      address: runtime.dropoffAddress,
      customerName: runtime.customerName,
    },
    itemsSummary: runtime.itemsSummary,
    config: buildAndroidHookConfig(runtime.orderNumber),
    emittedAt: new Date().toISOString(),
  };
}

/**
 * Core Zenvego Tracking State Machine:
 *   PENDING -> ASSIGNED / PICKED_UP / OUT_FOR_DELIVERY (AUTO-START GPS)
 *   ACTIVE  -> continuous ingestion, jitter filter, ETA, geofence, broadcast
 *   DELIVERED / CANCELLED -> flush trail, archive summary, AUTO-STOP GPS
 */
export class TrackingEngine {
  private readonly jitterFilter = new GpsJitterFilter();

  /** Restore any in-flight ACTIVE tracking sessions from DB after server restart. */
  async hydrateActiveSessionsFromDb(): Promise<number> {
    const activeSessions = await prisma.trackingSession.findMany({
      where: { status: 'ACTIVE' },
      include: { order: true, partner: true },
    });

    for (const s of activeSessions) {
      const runtime: ActiveSessionRuntime = {
        sessionId: s.id,
        orderId: s.orderId,
        orderNumber: s.order.orderNumber,
        orderStatus: s.order.status as OrderStatus,
        customerId: s.order.customerId,
        customerName: s.order.customerName,
        growerName: s.order.growerName,
        partnerId: s.partnerId,
        partnerName: s.partner.name,
        pickupLat: s.order.pickupLat,
        pickupLng: s.order.pickupLng,
        pickupAddress: s.order.pickupAddress,
        dropoffLat: s.order.dropoffLat,
        dropoffLng: s.order.dropoffLng,
        dropoffAddress: s.order.dropoffAddress,
        itemsSummary: s.order.itemsSummary,
        startedAtMs: s.startedAt.getTime(),
        totalDistanceM: s.totalDistanceM,
        breadcrumbCount: s.breadcrumbCount,
        speedSumKmh: s.averageSpeedKmh * Math.max(s.breadcrumbCount, 1),
        speedSamples: s.breadcrumbCount,
        arrivedPickup: s.arrivedPickup,
        arrivingSoon: s.arrivingSoon,
        lastFilterState:
          s.lastKnownLat != null && s.lastKnownLng != null
            ? {
                lat: s.lastKnownLat,
                lng: s.lastKnownLng,
                speedKmh: s.partner.lastSpeedKmh ?? 0,
                heading: s.partner.lastHeading ?? null,
                timestampMs: s.updatedAt.getTime(),
              }
            : undefined,
      };
      locationStore.setActiveSession(runtime);
    }

    if (activeSessions.length > 0) {
      console.log(`🔄 Hydrated ${activeSessions.length} active tracking session(s) from database.`);
    }
    return activeSessions.length;
  }

  /**
   * Handle order status webhook transitions from the main Zenvego backend.
   * Idempotent: repeating the same status keeps state consistent without duplicating sessions.
   */
  async handleOrderStatusTransition(input: OrderStatusWebhookInput): Promise<{
    order: OrderTrackingSnapshot['order'];
    sessionStatus: TrackingSessionStatus | null;
    trackingAction: 'STARTED' | 'CONTINUED' | 'STOPPED' | 'NONE';
    signal: TrackingStartSignal | TrackingStopSignal | null;
  }> {
    const existingOrder = await prisma.order.findUnique({
      where: { id: input.orderId },
      include: { partner: true },
    });

    if (!existingOrder) {
      throw Object.assign(new Error(`Order not found: ${input.orderId}`), { statusCode: 404 });
    }

    const eventTime = input.timestamp ? new Date(input.timestamp) : new Date();
    const targetPartnerId =
      input.partnerId !== undefined ? input.partnerId : existingOrder.partnerId;

    // Validate partner if specified
    let partnerRecord = existingOrder.partner;
    if (targetPartnerId && targetPartnerId !== existingOrder.partnerId) {
      const foundPartner = await prisma.deliveryPartner.findUnique({
        where: { id: targetPartnerId },
      });
      if (!foundPartner) {
        throw Object.assign(new Error(`DeliveryPartner not found: ${targetPartnerId}`), {
          statusCode: 404,
        });
      }
      partnerRecord = foundPartner;
    }

    // Build order update timestamps
    const orderUpdateData: Record<string, unknown> = {
      status: input.status,
      partnerId: targetPartnerId ?? null,
    };

    if (input.status === 'ASSIGNED' && !existingOrder.assignedAt) {
      orderUpdateData.assignedAt = eventTime;
    } else if (input.status === 'PICKED_UP') {
      if (!existingOrder.assignedAt) orderUpdateData.assignedAt = eventTime;
      if (!existingOrder.pickedUpAt) orderUpdateData.pickedUpAt = eventTime;
    } else if (input.status === 'OUT_FOR_DELIVERY') {
      if (!existingOrder.assignedAt) orderUpdateData.assignedAt = eventTime;
      if (!existingOrder.pickedUpAt) orderUpdateData.pickedUpAt = eventTime;
      if (!existingOrder.dispatchedAt) orderUpdateData.dispatchedAt = eventTime;
    } else if (input.status === 'DELIVERED') {
      orderUpdateData.deliveredAt = eventTime;
    } else if (input.status === 'CANCELLED') {
      orderUpdateData.cancelledAt = eventTime;
      orderUpdateData.cancelReason = input.cancelReason ?? 'Cancelled via webhook';
    }

    const updatedOrder = await prisma.order.update({
      where: { id: existingOrder.id },
      data: orderUpdateData,
      include: { partner: true },
    });

    // If partner was reassigned while an older session was ACTIVE, stop the previous partner first
    const prevActiveRuntime = locationStore.getActiveSessionByOrder(updatedOrder.id);
    if (
      prevActiveRuntime &&
      TRACKING_ACTIVE_STATUSES.has(input.status) &&
      targetPartnerId &&
      prevActiveRuntime.partnerId !== targetPartnerId
    ) {
      await this.stopSession(prevActiveRuntime.sessionId, 'REASSIGNED', eventTime);
    }

    let trackingAction: 'STARTED' | 'CONTINUED' | 'STOPPED' | 'NONE' = 'NONE';
    let sessionStatus: TrackingSessionStatus | null = null;
    let emittedSignal: TrackingStartSignal | TrackingStopSignal | null = null;

    if (TRACKING_ACTIVE_STATUSES.has(input.status)) {
      if (!updatedOrder.partnerId || !partnerRecord) {
        throw Object.assign(
          new Error(`Cannot transition order ${updatedOrder.orderNumber} to ${input.status} without an assigned partnerId`),
          { statusCode: 400 }
        );
      }

      const activeRuntime = locationStore.getActiveSessionByOrder(updatedOrder.id);
      if (activeRuntime && activeRuntime.partnerId === updatedOrder.partnerId) {
        // Update active session status and re-emit start signal so partner config stays synced
        activeRuntime.orderStatus = input.status;
        locationStore.setActiveSession(activeRuntime);
        trackingAction = 'CONTINUED';
        sessionStatus = 'ACTIVE';
        const signal = buildStartSignal(activeRuntime);
        emittedSignal = signal;
        trackingEventBus.emitEvent('partner:gps_start', {
          partnerId: updatedOrder.partnerId,
          signal,
        });
      } else {
        // Create new ACTIVE tracking session
        const createdSession = await prisma.trackingSession.create({
          data: {
            orderId: updatedOrder.id,
            partnerId: updatedOrder.partnerId,
            status: 'ACTIVE',
            startTrigger: input.status,
            startedAt: eventTime,
            startLat: partnerRecord.lastLat,
            startLng: partnerRecord.lastLng,
            lastKnownLat: partnerRecord.lastLat,
            lastKnownLng: partnerRecord.lastLng,
          },
        });

        await prisma.deliveryPartner.update({
          where: { id: updatedOrder.partnerId },
          data: {
            isOnline: true,
            isTrackingActive: true,
            activeOrderId: updatedOrder.id,
          },
        });

        const runtime: ActiveSessionRuntime = {
          sessionId: createdSession.id,
          orderId: updatedOrder.id,
          orderNumber: updatedOrder.orderNumber,
          orderStatus: input.status,
          customerId: updatedOrder.customerId,
          customerName: updatedOrder.customerName,
          growerName: updatedOrder.growerName,
          partnerId: updatedOrder.partnerId,
          partnerName: updatedOrder.partner?.name ?? partnerRecord.name,
          pickupLat: updatedOrder.pickupLat,
          pickupLng: updatedOrder.pickupLng,
          pickupAddress: updatedOrder.pickupAddress,
          dropoffLat: updatedOrder.dropoffLat,
          dropoffLng: updatedOrder.dropoffLng,
          dropoffAddress: updatedOrder.dropoffAddress,
          itemsSummary: updatedOrder.itemsSummary,
          startedAtMs: createdSession.startedAt.getTime(),
          totalDistanceM: 0,
          breadcrumbCount: 0,
          speedSumKmh: 0,
          speedSamples: 0,
          arrivedPickup: false,
          arrivingSoon: false,
        };

        locationStore.setActiveSession(runtime);
        trackingAction = 'STARTED';
        sessionStatus = 'ACTIVE';

        const signal = buildStartSignal(runtime);
        emittedSignal = signal;
        trackingEventBus.emitEvent('partner:gps_start', {
          partnerId: updatedOrder.partnerId,
          signal,
        });
      }
    } else if (TRACKING_STOP_STATUSES.has(input.status)) {
      const activeDbSessions = await prisma.trackingSession.findMany({
        where: { orderId: updatedOrder.id, status: 'ACTIVE' },
      });

      const reason = input.status === 'DELIVERED' ? 'DELIVERED' : 'CANCELLED';
      for (const s of activeDbSessions) {
        const stopSignal = await this.stopSession(s.id, reason, eventTime);
        emittedSignal = stopSignal;
        trackingAction = 'STOPPED';
      }
      sessionStatus = input.status === 'DELIVERED' ? 'COMPLETED' : 'CANCELLED';
    }

    const activeAfter = locationStore.getActiveSessionByOrder(updatedOrder.id);
    trackingEventBus.emitEvent('session:updated', {
      orderId: updatedOrder.id,
      orderNumber: updatedOrder.orderNumber,
      status: updatedOrder.status as OrderStatus,
      partnerId: updatedOrder.partnerId,
      partnerName: updatedOrder.partner?.name ?? null,
      sessionId: activeAfter?.sessionId ?? (emittedSignal?.sessionId ?? null),
      sessionStatus,
      isTrackingActive: Boolean(activeAfter),
      timestamp: new Date().toISOString(),
    });

    return {
      order: {
        id: updatedOrder.id,
        orderNumber: updatedOrder.orderNumber,
        customerId: updatedOrder.customerId,
        customerName: updatedOrder.customerName,
        growerName: updatedOrder.growerName,
        status: updatedOrder.status as OrderStatus,
        itemsSummary: updatedOrder.itemsSummary,
        pickupAddress: updatedOrder.pickupAddress,
        pickupLat: updatedOrder.pickupLat,
        pickupLng: updatedOrder.pickupLng,
        dropoffAddress: updatedOrder.dropoffAddress,
        dropoffLat: updatedOrder.dropoffLat,
        dropoffLng: updatedOrder.dropoffLng,
        assignedAt: updatedOrder.assignedAt?.toISOString() ?? null,
        pickedUpAt: updatedOrder.pickedUpAt?.toISOString() ?? null,
        dispatchedAt: updatedOrder.dispatchedAt?.toISOString() ?? null,
        deliveredAt: updatedOrder.deliveredAt?.toISOString() ?? null,
        cancelledAt: updatedOrder.cancelledAt?.toISOString() ?? null,
      },
      sessionStatus,
      trackingAction,
      signal: emittedSignal,
    };
  }

  /** Stop an active session, flush buffered breadcrumbs, archive summary, and emit tracking:stop. */
  async stopSession(
    sessionId: string,
    reason: TrackingStopSignal['reason'],
    endedAt: Date = new Date()
  ): Promise<TrackingStopSignal> {
    // Ensure every buffered breadcrumb for this session is persisted before finalizing summary
    await locationStore.flushNow();

    const dbSession = await prisma.trackingSession.findUnique({
      where: { id: sessionId },
      include: { order: true },
    });

    if (!dbSession) {
      throw Object.assign(new Error(`TrackingSession not found: ${sessionId}`), { statusCode: 404 });
    }

    const runtime = locationStore.getActiveSessionByOrder(dbSession.orderId);
    const totalDistanceM = Number((runtime?.totalDistanceM ?? dbSession.totalDistanceM).toFixed(1));
    const breadcrumbCount = Math.max(runtime?.breadcrumbCount ?? 0, dbSession.breadcrumbCount);
    const averageSpeedKmh =
      runtime && runtime.speedSamples > 0
        ? Number((runtime.speedSumKmh / runtime.speedSamples).toFixed(1))
        : dbSession.averageSpeedKmh;

    const durationSeconds = Math.max(
      0,
      Math.round((endedAt.getTime() - dbSession.startedAt.getTime()) / 1000)
    );

    const terminalStatus: TrackingSessionStatus =
      reason === 'CANCELLED' ? 'CANCELLED' : 'COMPLETED';

    const endLat = runtime?.lastFilterState?.lat ?? dbSession.lastKnownLat;
    const endLng = runtime?.lastFilterState?.lng ?? dbSession.lastKnownLng;

    await prisma.trackingSession.update({
      where: { id: sessionId },
      data: {
        status: terminalStatus,
        stopReason: reason,
        endedAt,
        durationSeconds,
        totalDistanceM,
        averageSpeedKmh,
        breadcrumbCount,
        endLat,
        endLng,
        lastRemainingM: reason === 'DELIVERED' ? 0 : dbSession.lastRemainingM,
        lastEtaSeconds: reason === 'DELIVERED' ? 0 : dbSession.lastEtaSeconds,
      },
    });

    // Clear partner's active tracking flag if this was their active order
    await prisma.deliveryPartner.updateMany({
      where: { id: dbSession.partnerId, activeOrderId: dbSession.orderId },
      data: {
        isTrackingActive: false,
        activeOrderId: null,
      },
    });

    locationStore.removeActiveSession(dbSession.orderId, dbSession.partnerId);

    const stopSignal: TrackingStopSignal = {
      action: 'STOP',
      sessionId: dbSession.id,
      orderId: dbSession.orderId,
      orderNumber: dbSession.order.orderNumber,
      reason,
      summary: {
        totalDistanceM,
        averageSpeedKmh,
        durationSeconds,
        breadcrumbCount,
      },
      emittedAt: new Date().toISOString(),
    };

    trackingEventBus.emitEvent('partner:gps_stop', {
      partnerId: dbSession.partnerId,
      signal: stopSignal,
    });

    return stopSignal;
  }

  /**
   * Ingest a live GPS coordinate update from a delivery partner (via Socket.IO or HTTP fallback).
   * Runs validation, jitter filtering, ETA/distance calculation, geofence detection,
   * cache update, DB batch buffering, and real-time broadcasts.
   */
  ingestLocationUpdate(
    partnerId: string,
    payload: IncomingLocationPayload,
    source: LocationSource = 'SOCKET'
  ): LocationIngestResult {
    const runtime = payload.orderId
      ? locationStore.getActiveSessionByOrder(payload.orderId)
      : locationStore.getActiveSessionByPartner(partnerId);

    if (!runtime || runtime.partnerId !== partnerId) {
      return { accepted: false, reason: 'NO_ACTIVE_SESSION' };
    }

    const timestampMs =
      payload.timestamp != null
        ? typeof payload.timestamp === 'number'
          ? payload.timestamp
          : Date.parse(payload.timestamp)
        : Date.now();
    const safeTimestampMs = Number.isFinite(timestampMs) ? timestampMs : Date.now();

    const reportedSpeedKmh =
      payload.speed == null
        ? null
        : payload.speedUnit === 'mps'
          ? payload.speed * 3.6
          : payload.speed;

    const filterResult = this.jitterFilter.evaluate(runtime.lastFilterState, {
      lat: payload.lat,
      lng: payload.lng,
      accuracyM: payload.accuracy ?? null,
      reportedSpeedKmh,
      reportedHeading: payload.heading ?? null,
      timestampMs: safeTimestampMs,
    });

    if (!filterResult.accepted) {
      return { accepted: false, reason: filterResult.reason };
    }

    // Update session runtime accumulators
    runtime.lastFilterState = {
      lat: filterResult.smoothedLat,
      lng: filterResult.smoothedLng,
      speedKmh: filterResult.smoothedSpeedKmh,
      heading: filterResult.heading,
      timestampMs: safeTimestampMs,
    };
    runtime.totalDistanceM += filterResult.deltaDistanceM;
    runtime.breadcrumbCount += 1;
    if (filterResult.smoothedSpeedKmh > 0) {
      runtime.speedSumKmh += filterResult.smoothedSpeedKmh;
      runtime.speedSamples += 1;
    }

    // Target pickup while ASSIGNED, dropoff once PICKED_UP / OUT_FOR_DELIVERY
    const headingToPickup = runtime.orderStatus === 'ASSIGNED';
    const targetLocation = headingToPickup
      ? { lat: runtime.pickupLat, lng: runtime.pickupLng }
      : { lat: runtime.dropoffLat, lng: runtime.dropoffLng };

    const remainingDistanceM = Math.round(
      haversineDistanceMeters(
        { lat: filterResult.smoothedLat, lng: filterResult.smoothedLng },
        targetLocation
      )
    );
    const etaSeconds = estimateEtaSeconds(remainingDistanceM, filterResult.smoothedSpeedKmh);
    const isoTimestamp = new Date(safeTimestampMs).toISOString();

    const broadcast: LiveLocationBroadcast = {
      sessionId: runtime.sessionId,
      orderId: runtime.orderId,
      orderNumber: runtime.orderNumber,
      orderStatus: runtime.orderStatus,
      partnerId: runtime.partnerId,
      partnerName: runtime.partnerName,
      lat: filterResult.smoothedLat,
      lng: filterResult.smoothedLng,
      rawLat: payload.lat,
      rawLng: payload.lng,
      heading: filterResult.heading,
      speedKmh: filterResult.smoothedSpeedKmh,
      accuracyM: payload.accuracy ?? null,
      target: headingToPickup ? 'PICKUP' : 'DROPOFF',
      targetLocation,
      remainingDistanceM,
      remainingDistanceText: formatDistance(remainingDistanceM),
      etaSeconds,
      etaText: formatEta(etaSeconds),
      totalDistanceM: Number(runtime.totalDistanceM.toFixed(1)),
      source,
      timestamp: isoTimestamp,
    };

    // Detect one-shot proximity geofence alerts
    let geofenceEvent: GeofenceBroadcast | undefined;
    if (
      headingToPickup &&
      !runtime.arrivedPickup &&
      remainingDistanceM <= env.AT_PICKUP_RADIUS_METERS
    ) {
      runtime.arrivedPickup = true;
      geofenceEvent = {
        sessionId: runtime.sessionId,
        orderId: runtime.orderId,
        orderNumber: runtime.orderNumber,
        partnerId: runtime.partnerId,
        type: 'AT_PICKUP',
        distanceM: remainingDistanceM,
        message: `${runtime.partnerName} has arrived near the grower pickup point.`,
        timestamp: isoTimestamp,
      };
    } else if (
      !headingToPickup &&
      !runtime.arrivingSoon &&
      remainingDistanceM <= env.ARRIVING_SOON_RADIUS_METERS
    ) {
      runtime.arrivingSoon = true;
      geofenceEvent = {
        sessionId: runtime.sessionId,
        orderId: runtime.orderId,
        orderNumber: runtime.orderNumber,
        partnerId: runtime.partnerId,
        type: 'ARRIVING_SOON',
        distanceM: remainingDistanceM,
        message: `${runtime.partnerName} is arriving soon with your fresh produce (${formatDistance(remainingDistanceM)} away)!`,
        timestamp: isoTimestamp,
      };
    }

    locationStore.recordLiveLocation(runtime, broadcast);
    trackingEventBus.emitEvent('location:updated', broadcast);
    if (geofenceEvent) {
      trackingEventBus.emitEvent('geofence:event', geofenceEvent);
    }

    return { accepted: true, broadcast, geofenceEvent };
  }

  /** Retrieve the active start signal for a partner reconnecting or opening the app. */
  getActiveStartSignalForPartner(partnerId: string): TrackingStartSignal | null {
    const runtime = locationStore.getActiveSessionByPartner(partnerId);
    if (!runtime) return null;
    return buildStartSignal(runtime);
  }

  /** Build complete live snapshot for Customer / Partner / Admin hydration. */
  async getOrderTrackingSnapshot(orderId: string): Promise<OrderTrackingSnapshot | null> {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        partner: true,
        sessions: {
          orderBy: { startedAt: 'desc' },
          take: 1,
        },
      },
    });

    if (!order) return null;

    const latestSession = order.sessions[0] ?? null;
    const liveLocation = locationStore.getLiveLocationByOrder(order.id);
    let recentTrail: BreadcrumbPoint[] = locationStore.getRecentTrail(order.id);

    // Fallback to DB trail if memory trail is empty (e.g. after server restart or completed order)
    if (recentTrail.length === 0 && latestSession) {
      const dbTrail = await prisma.locationBreadcrumb.findMany({
        where: { sessionId: latestSession.id },
        orderBy: { recordedAt: 'asc' },
        take: env.MAX_LIVE_TRAIL_POINTS,
      });
      recentTrail = dbTrail.map((b) => ({
        lat: b.lat,
        lng: b.lng,
        heading: b.heading,
        speedKmh: b.speedKmh,
        accuracyM: b.accuracyM,
        remainingM: b.remainingM,
        etaSeconds: b.etaSeconds,
        source: b.source as LocationSource,
        recordedAt: b.recordedAt.toISOString(),
      }));
    }

    const runtime = locationStore.getActiveSessionByOrder(order.id);

    return {
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        customerId: order.customerId,
        customerName: order.customerName,
        growerName: order.growerName,
        status: order.status as OrderStatus,
        itemsSummary: order.itemsSummary,
        pickupAddress: order.pickupAddress,
        pickupLat: order.pickupLat,
        pickupLng: order.pickupLng,
        dropoffAddress: order.dropoffAddress,
        dropoffLat: order.dropoffLat,
        dropoffLng: order.dropoffLng,
        assignedAt: order.assignedAt?.toISOString() ?? null,
        pickedUpAt: order.pickedUpAt?.toISOString() ?? null,
        dispatchedAt: order.dispatchedAt?.toISOString() ?? null,
        deliveredAt: order.deliveredAt?.toISOString() ?? null,
        cancelledAt: order.cancelledAt?.toISOString() ?? null,
      },
      partner: order.partner
        ? {
            id: order.partner.id,
            name: order.partner.name,
            phone: order.partner.phone,
            vehicleType: order.partner.vehicleType,
            vehicleNumber: order.partner.vehicleNumber,
            isOnline: order.partner.isOnline,
            isTrackingActive: Boolean(runtime) || order.partner.isTrackingActive,
          }
        : null,
      session: latestSession
        ? {
            id: latestSession.id,
            status: latestSession.status as TrackingSessionStatus,
            startTrigger: latestSession.startTrigger,
            stopReason: latestSession.stopReason,
            startedAt: latestSession.startedAt.toISOString(),
            endedAt: latestSession.endedAt?.toISOString() ?? null,
            durationSeconds: latestSession.durationSeconds,
            totalDistanceM: Number((runtime?.totalDistanceM ?? latestSession.totalDistanceM).toFixed(1)),
            averageSpeedKmh:
              runtime && runtime.speedSamples > 0
                ? Number((runtime.speedSumKmh / runtime.speedSamples).toFixed(1))
                : latestSession.averageSpeedKmh,
            breadcrumbCount: Math.max(runtime?.breadcrumbCount ?? 0, latestSession.breadcrumbCount),
            arrivedPickup: runtime?.arrivedPickup ?? latestSession.arrivedPickup,
            arrivingSoon: runtime?.arrivingSoon ?? latestSession.arrivingSoon,
          }
        : null,
      liveLocation,
      recentTrail,
    };
  }

  /** Build Admin Command Center global fleet snapshot. */
  async getFleetSnapshot(): Promise<{
    partners: FleetMemberSnapshot[];
    activeSessions: number;
    timestamp: string;
  }> {
    const partners = await prisma.deliveryPartner.findMany({
      orderBy: [{ isTrackingActive: 'desc' }, { isOnline: 'desc' }, { name: 'asc' }],
    });

    const activeSessions = locationStore.getAllActiveSessions();
    const sessionByPartner = new Map(activeSessions.map((s) => [s.partnerId, s]));

    const members: FleetMemberSnapshot[] = partners.map((p) => {
      const active = sessionByPartner.get(p.id);
      const live = active
        ? locationStore.getLiveLocationByOrder(active.orderId)
        : locationStore.getLiveLocationByPartner(p.id);

      return {
        partnerId: p.id,
        name: p.name,
        phone: p.phone,
        vehicleType: p.vehicleType,
        vehicleNumber: p.vehicleNumber,
        isOnline: p.isOnline,
        isTrackingActive: Boolean(active) || p.isTrackingActive,
        activeOrderId: active?.orderId ?? p.activeOrderId,
        activeOrderNumber: active?.orderNumber ?? live?.orderNumber ?? null,
        orderStatus: active?.orderStatus ?? null,
        customerName: active?.customerName ?? null,
        lat: live?.lat ?? p.lastLat,
        lng: live?.lng ?? p.lastLng,
        heading: live?.heading ?? p.lastHeading,
        speedKmh: live?.speedKmh ?? p.lastSpeedKmh,
        accuracyM: live?.accuracyM ?? p.lastAccuracyM,
        remainingDistanceM: live?.remainingDistanceM ?? null,
        remainingDistanceText: live?.remainingDistanceText ?? null,
        etaSeconds: live?.etaSeconds ?? null,
        etaText: live?.etaText ?? null,
        lastSeenAt: live?.timestamp ?? p.lastSeenAt?.toISOString() ?? null,
      };
    });

    return {
      partners: members,
      activeSessions: activeSessions.length,
      timestamp: new Date().toISOString(),
    };
  }

  /** Fetch archived route history and breadcrumbs from Prisma. */
  async getSessionRouteHistory(orderId: string) {
    await locationStore.flushNow();

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        pickupAddress: true,
        pickupLat: true,
        pickupLng: true,
        dropoffAddress: true,
        dropoffLat: true,
        dropoffLng: true,
      },
    });
    if (!order) return null;

    const sessions = await prisma.trackingSession.findMany({
      where: { orderId },
      orderBy: { startedAt: 'desc' },
      include: {
        partner: {
          select: { id: true, name: true, vehicleType: true, vehicleNumber: true },
        },
        breadcrumbs: {
          orderBy: { recordedAt: 'asc' },
        },
      },
    });

    return {
      order,
      sessions: sessions.map((s) => ({
        id: s.id,
        status: s.status,
        partner: s.partner,
        startTrigger: s.startTrigger,
        stopReason: s.stopReason,
        startedAt: s.startedAt.toISOString(),
        endedAt: s.endedAt?.toISOString() ?? null,
        durationSeconds: s.durationSeconds,
        totalDistanceM: s.totalDistanceM,
        averageSpeedKmh: s.averageSpeedKmh,
        breadcrumbCount: s.breadcrumbs.length,
        startLat: s.startLat,
        startLng: s.startLng,
        endLat: s.endLat,
        endLng: s.endLng,
        arrivedPickup: s.arrivedPickup,
        arrivingSoon: s.arrivingSoon,
        breadcrumbs: s.breadcrumbs.map((b) => ({
          lat: b.lat,
          lng: b.lng,
          heading: b.heading,
          speedKmh: b.speedKmh,
          accuracyM: b.accuracyM,
          remainingM: b.remainingM,
          etaSeconds: b.etaSeconds,
          source: b.source,
          recordedAt: b.recordedAt.toISOString(),
        })),
      })),
    };
  }
}

export const trackingEngine = new TrackingEngine();
