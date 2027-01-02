import Redis from 'ioredis';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import {
  BreadcrumbPoint,
  LiveLocationBroadcast,
  LocationSource,
  OrderStatus,
} from '../types/tracking.types';
import { JitterFilterState } from './geoUtils';

export interface ActiveSessionRuntime {
  sessionId: string;
  orderId: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  customerId: string;
  customerName: string;
  growerName: string;
  partnerId: string;
  partnerName: string;
  pickupLat: number;
  pickupLng: number;
  pickupAddress: string;
  dropoffLat: number;
  dropoffLng: number;
  dropoffAddress: string;
  itemsSummary: string | null;
  startedAtMs: number;
  totalDistanceM: number;
  breadcrumbCount: number;
  speedSumKmh: number;
  speedSamples: number;
  arrivedPickup: boolean;
  arrivingSoon: boolean;
  lastFilterState?: JitterFilterState;
}

interface BufferedBreadcrumb {
  sessionId: string;
  orderId: string;
  partnerId: string;
  lat: number;
  lng: number;
  heading: number | null;
  speedKmh: number | null;
  accuracyM: number | null;
  remainingM: number | null;
  etaSeconds: number | null;
  source: LocationSource;
  recordedAt: Date;
}

const REDIS_PREFIX = 'zenvego:tracking';

/**
 * Fast in-memory + Redis-ready live coordinate store & batched Prisma DB flusher.
 * Runs cleanly with ZERO external dependencies when REDIS_URL is empty or unreachable.
 */
export class LocationStore {
  private redis: Redis | null = null;
  private redisConnected = false;

  // Authoritative fast in-memory mirrors
  private activeSessionsByOrder = new Map<string, ActiveSessionRuntime>();
  private activeOrderByPartner = new Map<string, string>();
  private liveLocationByOrder = new Map<string, LiveLocationBroadcast>();
  private liveLocationByPartner = new Map<string, LiveLocationBroadcast>();
  private trailByOrder = new Map<string, BreadcrumbPoint[]>();

  // Batch write buffer for high-frequency breadcrumbs
  private breadcrumbBuffer: BufferedBreadcrumb[] = [];
  private dirtySessions = new Map<
    string,
    {
      totalDistanceM: number;
      averageSpeedKmh: number;
      breadcrumbCount: number;
      lastKnownLat: number;
      lastKnownLng: number;
      lastRemainingM: number;
      lastEtaSeconds: number;
      arrivedPickup: boolean;
      arrivingSoon: boolean;
    }
  >();
  private dirtyPartners = new Map<
    string,
    {
      lastLat: number;
      lastLng: number;
      lastHeading: number | null;
      lastSpeedKmh: number | null;
      lastAccuracyM: number | null;
      lastSeenAt: Date;
    }
  >();

  private flushTimer: NodeJS.Timeout | null = null;
  private flushing = false;
  private totalFlushedBreadcrumbs = 0;

  async start(): Promise<void> {
    if (env.REDIS_URL) {
      try {
        this.redis = new Redis(env.REDIS_URL, {
          lazyConnect: true,
          maxRetriesPerRequest: 2,
          enableOfflineQueue: false,
          retryStrategy: (times) => (times > 3 ? null : Math.min(times * 500, 2000)),
        });

        this.redis.on('ready', () => {
          this.redisConnected = true;
          console.log('✅ Redis connected for distributed live tracking cache.');
        });

        this.redis.on('error', (err) => {
          if (this.redisConnected) {
            console.warn('⚠️  Redis connection issue, using in-memory fallback:', err.message);
          }
          this.redisConnected = false;
        });

        this.redis.on('end', () => {
          this.redisConnected = false;
        });

        await this.redis.connect();
      } catch (err) {
        console.warn(
          '⚠️  Redis unavailable — continuing with in-memory fallback:',
          err instanceof Error ? err.message : String(err)
        );
        this.redisConnected = false;
        this.redis = null;
      }
    } else {
      console.log('ℹ️  REDIS_URL not configured — using fast in-memory live location store.');
    }

    if (!this.flushTimer) {
      this.flushTimer = setInterval(() => {
        void this.flushNow();
      }, env.BATCH_FLUSH_INTERVAL_MS);
      this.flushTimer.unref();
    }
  }

  async stop(): Promise<void> {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
    await this.flushNow();
    if (this.redis) {
      try {
        await this.redis.quit();
      } catch {
        this.redis.disconnect();
      }
      this.redis = null;
      this.redisConnected = false;
    }
  }

  getStats(): {
    mode: 'redis+memory' | 'memory-only';
    redisConnected: boolean;
    activeSessions: number;
    bufferedBreadcrumbs: number;
    totalFlushedBreadcrumbs: number;
  } {
    return {
      mode: this.redisConnected ? 'redis+memory' : 'memory-only',
      redisConnected: this.redisConnected,
      activeSessions: this.activeSessionsByOrder.size,
      bufferedBreadcrumbs: this.breadcrumbBuffer.length,
      totalFlushedBreadcrumbs: this.totalFlushedBreadcrumbs,
    };
  }

  setActiveSession(session: ActiveSessionRuntime): void {
    const previousOrderId = this.activeOrderByPartner.get(session.partnerId);
    if (previousOrderId && previousOrderId !== session.orderId) {
      // One active order per partner socket tracker at a time in the fast map
      this.activeOrderByPartner.delete(session.partnerId);
    }
    this.activeSessionsByOrder.set(session.orderId, session);
    this.activeOrderByPartner.set(session.partnerId, session.orderId);

    if (this.redis && this.redisConnected) {
      void this.redis
        .hset(`${REDIS_PREFIX}:active_sessions`, session.orderId, JSON.stringify({
          sessionId: session.sessionId,
          partnerId: session.partnerId,
          orderStatus: session.orderStatus,
        }))
        .catch(() => {});
    }
  }

  getActiveSessionByOrder(orderId: string): ActiveSessionRuntime | undefined {
    return this.activeSessionsByOrder.get(orderId);
  }

  getActiveSessionByPartner(partnerId: string): ActiveSessionRuntime | undefined {
    const orderId = this.activeOrderByPartner.get(partnerId);
    if (!orderId) return undefined;
    return this.activeSessionsByOrder.get(orderId);
  }

  getAllActiveSessions(): ActiveSessionRuntime[] {
    return Array.from(this.activeSessionsByOrder.values());
  }

  removeActiveSession(orderId: string, partnerId?: string): void {
    const existing = this.activeSessionsByOrder.get(orderId);
    const resolvedPartnerId = partnerId ?? existing?.partnerId;
    this.activeSessionsByOrder.delete(orderId);

    if (resolvedPartnerId && this.activeOrderByPartner.get(resolvedPartnerId) === orderId) {
      this.activeOrderByPartner.delete(resolvedPartnerId);
    }

    if (this.redis && this.redisConnected) {
      void this.redis.hdel(`${REDIS_PREFIX}:active_sessions`, orderId).catch(() => {});
      void this.redis.del(`${REDIS_PREFIX}:live:order:${orderId}`).catch(() => {});
    }
  }

  recordLiveLocation(session: ActiveSessionRuntime, broadcast: LiveLocationBroadcast): void {
    this.liveLocationByOrder.set(broadcast.orderId, broadcast);
    this.liveLocationByPartner.set(broadcast.partnerId, broadcast);

    const point: BreadcrumbPoint = {
      lat: broadcast.lat,
      lng: broadcast.lng,
      heading: broadcast.heading,
      speedKmh: broadcast.speedKmh,
      accuracyM: broadcast.accuracyM,
      remainingM: broadcast.remainingDistanceM,
      etaSeconds: broadcast.etaSeconds,
      source: broadcast.source,
      recordedAt: broadcast.timestamp,
    };

    let trail = this.trailByOrder.get(broadcast.orderId);
    if (!trail) {
      trail = [];
      this.trailByOrder.set(broadcast.orderId, trail);
    }
    trail.push(point);
    if (trail.length > env.MAX_LIVE_TRAIL_POINTS) {
      trail.splice(0, trail.length - env.MAX_LIVE_TRAIL_POINTS);
    }

    const avgSpeed =
      session.speedSamples > 0 ? Number((session.speedSumKmh / session.speedSamples).toFixed(1)) : 0;

    // Buffer DB writes for efficiency
    this.breadcrumbBuffer.push({
      sessionId: session.sessionId,
      orderId: session.orderId,
      partnerId: session.partnerId,
      lat: broadcast.lat,
      lng: broadcast.lng,
      heading: broadcast.heading,
      speedKmh: broadcast.speedKmh,
      accuracyM: broadcast.accuracyM,
      remainingM: broadcast.remainingDistanceM,
      etaSeconds: broadcast.etaSeconds,
      source: broadcast.source,
      recordedAt: new Date(broadcast.timestamp),
    });

    this.dirtySessions.set(session.sessionId, {
      totalDistanceM: Number(session.totalDistanceM.toFixed(1)),
      averageSpeedKmh: avgSpeed,
      breadcrumbCount: session.breadcrumbCount,
      lastKnownLat: broadcast.lat,
      lastKnownLng: broadcast.lng,
      lastRemainingM: broadcast.remainingDistanceM,
      lastEtaSeconds: broadcast.etaSeconds,
      arrivedPickup: session.arrivedPickup,
      arrivingSoon: session.arrivingSoon,
    });

    this.dirtyPartners.set(broadcast.partnerId, {
      lastLat: broadcast.lat,
      lastLng: broadcast.lng,
      lastHeading: broadcast.heading,
      lastSpeedKmh: broadcast.speedKmh,
      lastAccuracyM: broadcast.accuracyM,
      lastSeenAt: new Date(broadcast.timestamp),
    });

    // Mirror to Redis asynchronously when enabled
    if (this.redis && this.redisConnected) {
      const payload = JSON.stringify(broadcast);
      void this.redis
        .multi()
        .set(`${REDIS_PREFIX}:live:order:${broadcast.orderId}`, payload, 'EX', 3600)
        .set(`${REDIS_PREFIX}:live:partner:${broadcast.partnerId}`, payload, 'EX', 3600)
        .exec()
        .catch(() => {});
    }

    // Trigger eager flush when batch threshold is reached
    if (this.breadcrumbBuffer.length >= env.BATCH_FLUSH_MAX_SIZE) {
      void this.flushNow();
    }
  }

  getLiveLocationByOrder(orderId: string): LiveLocationBroadcast | null {
    return this.liveLocationByOrder.get(orderId) ?? null;
  }

  getLiveLocationByPartner(partnerId: string): LiveLocationBroadcast | null {
    return this.liveLocationByPartner.get(partnerId) ?? null;
  }

  getRecentTrail(orderId: string): BreadcrumbPoint[] {
    return [...(this.trailByOrder.get(orderId) ?? [])];
  }

  clearOrderLiveState(orderId: string): void {
    this.liveLocationByOrder.delete(orderId);
    this.trailByOrder.delete(orderId);
  }

  /**
   * Flush all buffered location breadcrumbs, session metrics, and partner latest coords to Prisma.
   * Safe to invoke concurrently; serializes writes cleanly.
   */
  async flushNow(): Promise<number> {
    if (this.flushing) return 0;
    if (
      this.breadcrumbBuffer.length === 0 &&
      this.dirtySessions.size === 0 &&
      this.dirtyPartners.size === 0
    ) {
      return 0;
    }

    this.flushing = true;
    const breadcrumbsToWrite = this.breadcrumbBuffer.splice(0, this.breadcrumbBuffer.length);
    const sessionsToUpdate = Array.from(this.dirtySessions.entries());
    this.dirtySessions.clear();
    const partnersToUpdate = Array.from(this.dirtyPartners.entries());
    this.dirtyPartners.clear();

    try {
      if (breadcrumbsToWrite.length > 0) {
        await prisma.locationBreadcrumb.createMany({
          data: breadcrumbsToWrite,
        });
        this.totalFlushedBreadcrumbs += breadcrumbsToWrite.length;
      }

      if (sessionsToUpdate.length > 0) {
        await Promise.all(
          sessionsToUpdate.map(([sessionId, data]) =>
            prisma.trackingSession
              .update({
                where: { id: sessionId },
                data,
              })
              .catch(() => {
                // Ignore if session was deleted externally during test cleanup
              })
          )
        );
      }

      if (partnersToUpdate.length > 0) {
        await Promise.all(
          partnersToUpdate.map(([partnerId, data]) =>
            prisma.deliveryPartner
              .update({
                where: { id: partnerId },
                data,
              })
              .catch(() => {})
          )
        );
      }

      return breadcrumbsToWrite.length;
    } catch (err) {
      console.error('❌ Failed to flush tracking batch to DB (re-queuing):', err);
      // Put breadcrumbs back at the front so no data is lost
      this.breadcrumbBuffer.unshift(...breadcrumbsToWrite);
      for (const [k, v] of sessionsToUpdate) {
        if (!this.dirtySessions.has(k)) this.dirtySessions.set(k, v);
      }
      for (const [k, v] of partnersToUpdate) {
        if (!this.dirtyPartners.has(k)) this.dirtyPartners.set(k, v);
      }
      return 0;
    } finally {
      this.flushing = false;
    }
  }
}

export const locationStore = new LocationStore();
