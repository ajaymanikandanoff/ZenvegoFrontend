import http from 'http';
import path from 'path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import { disconnectPrisma } from './config/prisma';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { createTrackingRouter } from './routes/tracking.routes';
import { createWebhookRouter } from './routes/webhook.routes';
import { locationStore } from './services/locationStore';
import { trackingEngine } from './services/trackingEngine';
import { attachSocketServer } from './sockets/socketHandler';

async function bootstrap() {
  const app = express();
  const httpServer = http.createServer(app);

  // Relax CSP slightly for the minimal Leaflet/OpenStreetMap test harness UI
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: env.allowedOriginsList === '*' ? true : env.allowedOriginsList,
      credentials: true,
    })
  );

  // Preserve raw JSON buffer for HMAC-SHA256 webhook signature verification
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    })
  );

  // Initialize Socket.IO engine & pub/sub bridge
  const { getSocketStats, cleanup: cleanupSockets } = attachSocketServer(httpServer);

  // REST API & Webhooks (mounted on both /api/* and /api/v1/* for compatibility)
  const trackingRouter = createTrackingRouter(getSocketStats);
  const webhookRouter = createWebhookRouter();
  app.use('/api/tracking', trackingRouter);
  app.use('/api/v1/tracking', trackingRouter);
  app.use('/api/webhooks', webhookRouter);
  app.use('/api/v1/webhooks', webhookRouter);

  // Minimal Leaflet + Socket.IO test harness UI
  const testClientDir = path.resolve(process.cwd(), 'test-client');
  app.use('/test-client', express.static(testClientDir));
  app.get('/', (_req, res) => {
    res.sendFile(path.join(testClientDir, 'index.html'));
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  // Initialize store (Redis or in-memory fallback) & restore active DB sessions
  await locationStore.start();
  await trackingEngine.hydrateActiveSessionsFromDb();

  httpServer.listen(env.PORT, () => {
    console.log('');
    console.log('🌿 Zenvego Real-Time Delivery Tracking Module');
    console.log(`   ➜ HTTP + WebSocket : http://localhost:${env.PORT}`);
    console.log(`   ➜ Test Harness UI  : http://localhost:${env.PORT}/test-client`);
    console.log(`   ➜ Health Check     : http://localhost:${env.PORT}/api/tracking/health`);
    console.log(`   ➜ Store Mode       : ${locationStore.getStats().mode}`);
    console.log(`   ➜ Environment      : ${env.NODE_ENV}`);
    console.log('');
  });

  // Graceful shutdown: flush buffered GPS breadcrumbs before exiting
  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\n🛑 Received ${signal}. Flushing GPS breadcrumbs & shutting down gracefully...`);
    try {
      cleanupSockets();
      await locationStore.stop();
      await disconnectPrisma();
      httpServer.close(() => {
        console.log('✅ Clean shutdown complete.');
        process.exit(0);
      });
      setTimeout(() => process.exit(0), 3000).unref();
    } catch (err) {
      console.error('❌ Error during shutdown:', err);
      process.exit(1);
    }
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('❌ Fatal bootstrap error:', err);
  process.exit(1);
});
