import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { verifyWebhookAuth } from '../middleware/auth';
import { trackingEngine } from '../services/trackingEngine';
import { OrderStatus } from '../types/tracking.types';

const webhookBodySchema = z.object({
  orderId: z.string().min(1),
  status: z.enum([
    'PENDING',
    'ASSIGNED',
    'PICKED_UP',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'CANCELLED',
  ]),
  partnerId: z.string().min(1).nullable().optional(),
  cancelReason: z.string().max(300).optional(),
  timestamp: z.string().optional(),
});

const convenienceBodySchema = z.object({
  partnerId: z.string().min(1).nullable().optional(),
  cancelReason: z.string().max(300).optional(),
  timestamp: z.string().optional(),
});

export function createWebhookRouter(): Router {
  const router = Router();

  router.use(verifyWebhookAuth);

  /**
   * Canonical Zenvego Order Status Webhook
   * Triggers tracking:start on ASSIGNED | PICKED_UP | OUT_FOR_DELIVERY
   * Triggers tracking:stop  on DELIVERED | CANCELLED
   */
  router.post('/order-status', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = webhookBodySchema.parse(req.body);
      const result = await trackingEngine.handleOrderStatusTransition(parsed);
      res.json({ ok: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  // Convenience action endpoints for clean main-backend integration
  const actionRoutes: Array<{ path: string; status: OrderStatus }> = [
    { path: '/orders/:orderId/accept', status: 'ASSIGNED' },
    { path: '/orders/:orderId/pickup', status: 'PICKED_UP' },
    { path: '/orders/:orderId/dispatch', status: 'OUT_FOR_DELIVERY' },
    { path: '/orders/:orderId/deliver', status: 'DELIVERED' },
    { path: '/orders/:orderId/cancel', status: 'CANCELLED' },
  ];

  for (const route of actionRoutes) {
    router.post(route.path, async (req: Request, res: Response, next: NextFunction) => {
      try {
        const orderId = String(req.params.orderId);
        const body = convenienceBodySchema.parse(req.body ?? {});
        const result = await trackingEngine.handleOrderStatusTransition({
          orderId,
          status: route.status,
          partnerId: body.partnerId,
          cancelReason: body.cancelReason,
          timestamp: body.timestamp,
        });
        res.json({ ok: true, ...result });
      } catch (err) {
        next(err);
      }
    });
  }

  return router;
}
