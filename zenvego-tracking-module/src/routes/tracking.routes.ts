import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { authenticate, requireRoles, signTrackingToken } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { locationStore } from '../services/locationStore';
import { trackingEngine } from '../services/trackingEngine';
import { UserRole } from '../types/tracking.types';

const devTokenSchema = z.object({
  sub: z.string().min(1),
  role: z.enum(['CUSTOMER', 'PARTNER', 'ADMIN', 'SYSTEM']),
  name: z.string().optional(),
});

const createOrderSchema = z.object({
  orderNumber: z.string().min(3).max(40).optional(),
  customerId: z.string().min(1),
  customerName: z.string().min(1).default('Zenvego Customer'),
  growerName: z.string().min(1).default('Local Urban Farm'),
  partnerId: z.string().min(1).nullable().optional(),
  itemsSummary: z.string().max(300).optional(),
  pickupAddress: z.string().min(3),
  pickupLat: z.number().finite().min(-90).max(90),
  pickupLng: z.number().finite().min(-180).max(180),
  dropoffAddress: z.string().min(3),
  dropoffLat: z.number().finite().min(-90).max(90),
  dropoffLng: z.number().finite().min(-180).max(180),
});

const httpLocationSchema = z.object({
  orderId: z.string().min(1).optional(),
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  heading: z.number().finite().min(-360).max(360).nullable().optional(),
  speed: z.number().finite().min(0).max(300).nullable().optional(),
  speedUnit: z.enum(['kmh', 'mps']).optional().default('kmh'),
  accuracy: z.number().finite().min(0).max(5000).nullable().optional(),
  timestamp: z.union([z.number().finite(), z.string()]).optional(),
});

export function createTrackingRouter(
  getSocketStats: () => {
    connectedClients: number;
    onlinePartners: number;
    rateLimiter: { trackedSockets: number; totalDropped: number };
  }
): Router {
  const router = Router();

  /** Public health & diagnostic endpoint */
  router.get('/health', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({
        ok: true,
        service: 'zenvego-tracking-module',
        environment: env.NODE_ENV,
        uptimeSeconds: Math.round(process.uptime()),
        database: 'connected',
        store: locationStore.getStats(),
        sockets: getSocketStats(),
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * Non-production JWT minting helper for the local test harness & integration tests.
   * Disabled automatically when NODE_ENV=production.
   */
  router.post('/dev-token', (req: Request, res: Response, next: NextFunction) => {
    if (env.isProd) {
      next(new AppError(404, 'NOT_FOUND', 'dev-token endpoint is disabled in production'));
      return;
    }
    const parsed = devTokenSchema.safeParse(req.body);
    if (!parsed.success) {
      next(parsed.error);
      return;
    }
    const token = signTrackingToken({
      sub: parsed.data.sub,
      role: parsed.data.role as UserRole,
      name: parsed.data.name,
    });
    res.json({
      ok: true,
      token,
      claims: parsed.data,
    });
  });

  /**
   * Non-production catalog helper so the minimal test harness can list seeded orders & partners
   * and issue role JWTs without hardcoding IDs.
   */
  router.get('/dev-catalog', async (_req: Request, res: Response, next: NextFunction) => {
    if (env.isProd) {
      next(new AppError(404, 'NOT_FOUND', 'dev-catalog endpoint is disabled in production'));
      return;
    }
    try {
      const [orders, partners] = await Promise.all([
        prisma.order.findMany({
          orderBy: { createdAt: 'asc' },
          include: { partner: { select: { id: true, name: true, vehicleType: true } } },
        }),
        prisma.deliveryPartner.findMany({ orderBy: { name: 'asc' } }),
      ]);
      res.json({ ok: true, orders, partners });
    } catch (err) {
      next(err);
    }
  });

  // --- All routes below require valid Bearer JWT ---
  router.use(authenticate);

  /** List orders visible to the authenticated role */
  router.get('/orders', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.user!;
      const where =
        user.role === 'CUSTOMER'
          ? { customerId: user.sub }
          : user.role === 'PARTNER'
            ? { partnerId: user.sub }
            : {};

      const orders = await prisma.order.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        include: {
          partner: {
            select: {
              id: true,
              name: true,
              vehicleType: true,
              isOnline: true,
              isTrackingActive: true,
            },
          },
        },
      });
      res.json({ ok: true, orders });
    } catch (err) {
      next(err);
    }
  });

  /** Create a new order (Admin / System / Customer) for integration or test harness */
  router.post(
    '/orders',
    requireRoles('ADMIN', 'SYSTEM', 'CUSTOMER'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = createOrderSchema.parse(req.body);
        const orderNumber =
          parsed.orderNumber ?? `ZVG-${Math.floor(10000 + Math.random() * 89999)}`;

        const order = await prisma.order.create({
          data: {
            orderNumber,
            customerId: req.user!.role === 'CUSTOMER' ? req.user!.sub : parsed.customerId,
            customerName: parsed.customerName,
            growerName: parsed.growerName,
            partnerId: parsed.partnerId ?? null,
            itemsSummary: parsed.itemsSummary ?? 'Fresh Seasonal Produce Basket',
            pickupAddress: parsed.pickupAddress,
            pickupLat: parsed.pickupLat,
            pickupLng: parsed.pickupLng,
            dropoffAddress: parsed.dropoffAddress,
            dropoffLat: parsed.dropoffLat,
            dropoffLng: parsed.dropoffLng,
            status: 'PENDING',
          },
        });

        res.status(201).json({ ok: true, order });
      } catch (err) {
        next(err);
      }
    }
  );

  /** Get live tracking snapshot + ETA + remaining distance + recent breadcrumb trail */
  router.get('/orders/:orderId', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orderId = String(req.params.orderId);
      const snapshot = await trackingEngine.getOrderTrackingSnapshot(orderId);
      if (!snapshot) {
        throw new AppError(404, 'ORDER_NOT_FOUND', `Order not found: ${orderId}`);
      }

      const user = req.user!;
      const isCustomerOwner = user.role === 'CUSTOMER' && snapshot.order.customerId === user.sub;
      const isAssignedPartner = user.role === 'PARTNER' && snapshot.partner?.id === user.sub;
      const isPrivileged = user.role === 'ADMIN' || user.role === 'SYSTEM';

      if (!isCustomerOwner && !isAssignedPartner && !isPrivileged) {
        throw new AppError(403, 'FORBIDDEN', 'You are not authorized to view this order tracking data');
      }

      res.json({ ok: true, snapshot });
    } catch (err) {
      next(err);
    }
  });

  /** Get persisted route history & archived session summary */
  router.get('/orders/:orderId/history', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orderId = String(req.params.orderId);
      const order = await prisma.order.findUnique({
        where: { id: orderId },
        select: { id: true, customerId: true, partnerId: true },
      });
      if (!order) {
        throw new AppError(404, 'ORDER_NOT_FOUND', `Order not found: ${orderId}`);
      }

      const user = req.user!;
      const allowed =
        user.role === 'ADMIN' ||
        user.role === 'SYSTEM' ||
        (user.role === 'CUSTOMER' && order.customerId === user.sub) ||
        (user.role === 'PARTNER' && order.partnerId === user.sub);
      if (!allowed) {
        throw new AppError(403, 'FORBIDDEN', 'Access denied to order history');
      }

      const history = await trackingEngine.getSessionRouteHistory(orderId);
      res.json({ ok: true, history });
    } catch (err) {
      next(err);
    }
  });

  /** Force flush buffered breadcrumbs for deterministic reporting/testing */
  router.post(
    '/flush',
    requireRoles('ADMIN', 'SYSTEM'),
    async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const flushedCount = await locationStore.flushNow();
        res.json({ ok: true, flushedCount, store: locationStore.getStats() });
      } catch (err) {
        next(err);
      }
    }
  );

  /** Admin / System: list all delivery partners */
  router.get(
    '/partners',
    requireRoles('ADMIN', 'SYSTEM'),
    async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const partners = await prisma.deliveryPartner.findMany({ orderBy: { name: 'asc' } });
        res.json({ ok: true, partners });
      } catch (err) {
        next(err);
      }
    }
  );

  /**
   * Delivery Partner startup recovery endpoint:
   * Called when Android Foreground Service / PWA opens to check whether GPS should be ON.
   */
  router.get(
    '/partners/me/active-task',
    requireRoles('PARTNER'),
    async (req: Request, res: Response) => {
      const signal = trackingEngine.getActiveStartSignalForPartner(req.user!.sub);
      res.json({
        ok: true,
        shouldTrackGps: Boolean(signal),
        trackingConfig: signal,
      });
    }
  );

  /**
   * HTTP REST fallback for GPS pings (used when a mobile device's WebSocket briefly drops).
   * Feeds the exact same TrackingEngine pipeline (filter -> ETA -> broadcast -> DB batch).
   */
  router.post(
    '/partners/me/location',
    requireRoles('PARTNER'),
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = httpLocationSchema.parse(req.body);
        const result = trackingEngine.ingestLocationUpdate(req.user!.sub, parsed, 'HTTP_FALLBACK');
        if (!result.accepted && result.reason === 'NO_ACTIVE_SESSION') {
          throw new AppError(409, 'NO_ACTIVE_SESSION', 'Partner has no active delivery tracking session');
        }
        res.status(result.accepted ? 202 : 200).json({
          ok: true,
          accepted: result.accepted,
          reason: result.reason ?? null,
          location: result.broadcast ?? null,
          geofenceEvent: result.geofenceEvent ?? null,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  /** Admin Command Center global fleet snapshot */
  router.get(
    '/fleet',
    requireRoles('ADMIN', 'SYSTEM'),
    async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const fleet = await trackingEngine.getFleetSnapshot();
        res.json({ ok: true, ...fleet });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
