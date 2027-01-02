import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { z } from 'zod';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { extractBearerToken, verifyTrackingToken } from '../middleware/auth';
import { trackingEventBus } from '../services/eventEmitter';
import { trackingEngine } from '../services/trackingEngine';
import {
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketData,
} from '../types/tracking.types';
import { SocketRateLimiter } from './rateLimiter';

const locationPayloadSchema = z.object({
  orderId: z.string().min(1).optional(),
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  heading: z.number().finite().min(-360).max(360).nullable().optional(),
  speed: z.number().finite().min(0).max(300).nullable().optional(),
  speedUnit: z.enum(['kmh', 'mps']).optional().default('kmh'),
  accuracy: z.number().finite().min(0).max(5000).nullable().optional(),
  timestamp: z.union([z.number().finite(), z.string()]).optional(),
});

const gpsStatusSchema = z.object({
  orderId: z.string().optional(),
  active: z.boolean(),
  permissionState: z.enum(['granted', 'denied', 'prompt', 'unknown']).optional(),
  mode: z
    .enum(['WEB_WATCH_POSITION', 'ANDROID_FOREGROUND_SERVICE', 'IOS_BACKGROUND', 'SIMULATOR'])
    .optional(),
  errorMessage: z.string().max(300).optional(),
  timestamp: z.string().optional(),
});

export type ZenvegoSocketServer = SocketIOServer<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

type ZenvegoSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

const orderRoom = (orderId: string) => `order:${orderId}`;
const partnerRoom = (partnerId: string) => `partner:${partnerId}`;
const ADMIN_FLEET_ROOM = 'admin:fleet';

export function attachSocketServer(httpServer: HttpServer): {
  io: ZenvegoSocketServer;
  getSocketStats: () => {
    connectedClients: number;
    onlinePartners: number;
    rateLimiter: { trackedSockets: number; totalDropped: number };
  };
  cleanup: () => void;
} {
  const io: ZenvegoSocketServer = new SocketIOServer(httpServer, {
    cors: {
      origin: env.allowedOriginsList === '*' ? true : env.allowedOriginsList,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingInterval: 15_000,
    pingTimeout: 10_000,
    transports: ['websocket', 'polling'],
  });

  const rateLimiter = new SocketRateLimiter();
  const partnerSocketCounts = new Map<string, number>();

  // --- JWT Handshake Authentication Middleware ---
  io.use((socket, next) => {
    try {
      const authToken =
        (typeof socket.handshake.auth?.token === 'string' && socket.handshake.auth.token) ||
        extractBearerToken(socket.handshake.headers.authorization) ||
        (typeof socket.handshake.query?.token === 'string' ? socket.handshake.query.token : null);

      if (!authToken) {
        next(new Error('AUTH_REQUIRED: Missing JWT token in Socket.IO handshake'));
        return;
      }

      const user = verifyTrackingToken(authToken);
      socket.data.user = user;
      socket.data.joinedOrders = new Set();
      next();
    } catch {
      next(new Error('INVALID_TOKEN: Invalid or expired JWT token'));
    }
  });

  // --- Internal Event Bus -> Socket.IO Broadcast Wiring ---
  const onGpsStart = ({ partnerId, signal }: { partnerId: string; signal: Parameters<ServerToClientEvents['tracking:start']>[0] }) => {
    const room = partnerRoom(partnerId);
    const activeSockets = io.sockets.adapter.rooms.get(room)?.size ?? 0;
    if (activeSockets > 0) {
      io.to(room).emit('tracking:start', signal);
    } else {
      // Fallback: wake up backgrounded Android/iOS Delivery App via FCM/APNs
      void trackingEventBus.notifyPushWakeup(partnerId, signal);
    }
  };

  const onGpsStop = ({ partnerId, signal }: { partnerId: string; signal: Parameters<ServerToClientEvents['tracking:stop']>[0] }) => {
    const room = partnerRoom(partnerId);
    const activeSockets = io.sockets.adapter.rooms.get(room)?.size ?? 0;
    if (activeSockets > 0) {
      io.to(room).emit('tracking:stop', signal);
    } else {
      void trackingEventBus.notifyPushWakeup(partnerId, signal);
    }
  };

  const onLocationUpdated = (broadcast: Parameters<ServerToClientEvents['order:location']>[0]) => {
    io.to(orderRoom(broadcast.orderId)).emit('order:location', broadcast);
    io.to(ADMIN_FLEET_ROOM).emit('fleet:location', broadcast);
  };

  const onSessionUpdated = (status: Parameters<ServerToClientEvents['order:status']>[0]) => {
    io.to(orderRoom(status.orderId)).emit('order:status', status);
    io.to(ADMIN_FLEET_ROOM).emit('fleet:status', status);
  };

  const onGeofenceEvent = (event: Parameters<ServerToClientEvents['order:geofence']>[0]) => {
    io.to(orderRoom(event.orderId)).emit('order:geofence', event);
    io.to(ADMIN_FLEET_ROOM).emit('fleet:geofence', event);
  };

  trackingEventBus.onEvent('partner:gps_start', onGpsStart);
  trackingEventBus.onEvent('partner:gps_stop', onGpsStop);
  trackingEventBus.onEvent('location:updated', onLocationUpdated);
  trackingEventBus.onEvent('session:updated', onSessionUpdated);
  trackingEventBus.onEvent('geofence:event', onGeofenceEvent);

  // --- Connection Lifecycle ---
  io.on('connection', async (socket: ZenvegoSocket) => {
    const { user } = socket.data;
    console.log(`🔌 Socket connected: id=${socket.id} role=${user.role} sub=${user.sub}`);

    // Auto-enroll Delivery Partner into their private command room & resume active GPS if needed
    if (user.role === 'PARTNER') {
      await socket.join(partnerRoom(user.sub));
      const count = (partnerSocketCounts.get(user.sub) ?? 0) + 1;
      partnerSocketCounts.set(user.sub, count);

      if (count === 1) {
        await prisma.deliveryPartner
          .update({
            where: { id: user.sub },
            data: { isOnline: true, lastSeenAt: new Date() },
          })
          .catch(() => {});
      }

      // Immediately sync active task so a reconnecting device auto-activates GPS
      const activeSignal = trackingEngine.getActiveStartSignalForPartner(user.sub);
      if (activeSignal) {
        socket.emit('tracking:start', activeSignal);
      }
    }

    // Auto-enroll Admin / System into global fleet room
    if (user.role === 'ADMIN' || user.role === 'SYSTEM') {
      await socket.join(ADMIN_FLEET_ROOM);
      const fleet = await trackingEngine.getFleetSnapshot();
      socket.emit('fleet:snapshot', fleet);
    }

    // Join a specific order's private tracking room (with ownership authorization)
    socket.on('order:join', async (payload, ack) => {
      try {
        const orderId = payload?.orderId;
        if (!orderId || typeof orderId !== 'string') {
          ack?.({ ok: false, code: 'INVALID_ORDER_ID', message: 'orderId is required' });
          return;
        }

        const snapshot = await trackingEngine.getOrderTrackingSnapshot(orderId);
        if (!snapshot) {
          ack?.({ ok: false, code: 'ORDER_NOT_FOUND', message: `Order not found: ${orderId}` });
          return;
        }

        // Strict room authorization
        const isCustomerOwner = user.role === 'CUSTOMER' && snapshot.order.customerId === user.sub;
        const isAssignedPartner = user.role === 'PARTNER' && snapshot.partner?.id === user.sub;
        const isPrivileged = user.role === 'ADMIN' || user.role === 'SYSTEM';

        if (!isCustomerOwner && !isAssignedPartner && !isPrivileged) {
          ack?.({
            ok: false,
            code: 'FORBIDDEN',
            message: 'You are not authorized to track this order',
          });
          socket.emit('tracking:error', {
            code: 'FORBIDDEN',
            message: `Access denied for order ${orderId}`,
          });
          return;
        }

        await socket.join(orderRoom(orderId));
        socket.data.joinedOrders.add(orderId);
        socket.emit('order:snapshot', snapshot);
        ack?.({ ok: true, data: { orderId, status: snapshot.order.status } });
      } catch (err) {
        ack?.({
          ok: false,
          code: 'JOIN_FAILED',
          message: err instanceof Error ? err.message : 'Failed to join order room',
        });
      }
    });

    socket.on('order:leave', async (payload, ack) => {
      if (payload?.orderId) {
        await socket.leave(orderRoom(payload.orderId));
        socket.data.joinedOrders.delete(payload.orderId);
      }
      ack?.({ ok: true });
    });

    socket.on('fleet:join', async (ack) => {
      if (user.role !== 'ADMIN' && user.role !== 'SYSTEM') {
        ack?.({ ok: false, code: 'FORBIDDEN', message: 'Admin role required for fleet room' });
        return;
      }
      await socket.join(ADMIN_FLEET_ROOM);
      const fleet = await trackingEngine.getFleetSnapshot();
      socket.emit('fleet:snapshot', fleet);
      ack?.({ ok: true, data: { activeSessions: fleet.activeSessions } });
    });

    // High-frequency GPS ingestion from Delivery Partner device
    socket.on('location:update', (rawPayload, ack) => {
      if (user.role !== 'PARTNER') {
        ack?.({
          ok: false,
          code: 'FORBIDDEN',
          accepted: false,
          message: 'Only DELIVERY PARTNER role may emit location:update',
        });
        return;
      }

      const rate = rateLimiter.check(socket.id);
      if (!rate.allowed) {
        ack?.({
          ok: false,
          code: 'RATE_LIMITED',
          accepted: false,
          message: `GPS ping throttled (${rate.reason}). Retry in ${rate.retryAfterMs}ms`,
        });
        return;
      }

      const parsed = locationPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({
          ok: false,
          code: 'VALIDATION_ERROR',
          accepted: false,
          message: 'Invalid GPS coordinate payload',
          data: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const result = trackingEngine.ingestLocationUpdate(user.sub, parsed.data, 'SOCKET');
      ack?.({
        ok: true,
        accepted: result.accepted,
        code: result.accepted ? 'ACCEPTED' : result.reason,
        data: result.broadcast
          ? {
              remainingDistanceM: result.broadcast.remainingDistanceM,
              etaSeconds: result.broadcast.etaSeconds,
              etaText: result.broadcast.etaText,
            }
          : undefined,
      });
    });

    // Device GPS permission / foreground-service health acknowledgement
    socket.on('tracking:gps_status', (rawPayload, ack) => {
      if (user.role !== 'PARTNER') {
        ack?.({ ok: false, code: 'FORBIDDEN', message: 'Partner role required' });
        return;
      }

      const parsed = gpsStatusSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, code: 'VALIDATION_ERROR', message: 'Invalid GPS status payload' });
        return;
      }

      io.to(ADMIN_FLEET_ROOM).emit('partner:gps_status', {
        ...parsed.data,
        partnerId: user.sub,
        partnerName: user.name ?? user.sub,
      });
      ack?.({ ok: true });
    });

    socket.on('ping:health', (ack) => {
      ack?.({ ok: true, serverTime: new Date().toISOString() });
    });

    socket.on('disconnect', async (reason) => {
      rateLimiter.remove(socket.id);
      if (user.role === 'PARTNER') {
        const nextCount = Math.max(0, (partnerSocketCounts.get(user.sub) ?? 1) - 1);
        if (nextCount === 0) {
          partnerSocketCounts.delete(user.sub);
          await prisma.deliveryPartner
            .update({
              where: { id: user.sub },
              data: { isOnline: false, lastSeenAt: new Date() },
            })
            .catch(() => {});
        } else {
          partnerSocketCounts.set(user.sub, nextCount);
        }
      }
      console.log(`🔌 Socket disconnected: id=${socket.id} role=${user.role} reason=${reason}`);
    });
  });

  const getSocketStats = () => ({
    connectedClients: io.engine.clientsCount,
    onlinePartners: partnerSocketCounts.size,
    rateLimiter: rateLimiter.getStats(),
  });

  const cleanup = () => {
    trackingEventBus.offEvent('partner:gps_start', onGpsStart);
    trackingEventBus.offEvent('partner:gps_stop', onGpsStop);
    trackingEventBus.offEvent('location:updated', onLocationUpdated);
    trackingEventBus.offEvent('session:updated', onSessionUpdated);
    trackingEventBus.offEvent('geofence:event', onGeofenceEvent);
    io.close();
  };

  return { io, getSocketStats, cleanup };
}
