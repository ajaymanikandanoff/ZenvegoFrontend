import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4050),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  ALLOWED_ORIGINS: z.string().default('*'),
  DATABASE_URL: z.string().min(1).default('file:./dev.db'),

  JWT_SECRET: z
    .string()
    .min(16, 'JWT_SECRET must be at least 16 characters')
    .default('zenvego-local-dev-jwt-secret-key-2027-minimum-32-chars'),
  JWT_EXPIRES_IN: z.string().default('12h'),
  WEBHOOK_SECRET: z.string().min(8).default('zenvego-local-dev-webhook-secret'),

  REDIS_URL: z.string().optional().default(''),

  GPS_MAX_ACCURACY_METERS: z.coerce.number().positive().default(100),
  GPS_MIN_DISTANCE_METERS: z.coerce.number().nonnegative().default(5),
  GPS_MAX_SPEED_KMH: z.coerce.number().positive().default(130),
  GPS_RATE_LIMIT_MS: z.coerce.number().int().nonnegative().default(800),
  GPS_HEARTBEAT_MS: z.coerce.number().int().positive().default(15000),

  BATCH_FLUSH_INTERVAL_MS: z.coerce.number().int().positive().default(4000),
  BATCH_FLUSH_MAX_SIZE: z.coerce.number().int().positive().default(25),
  MAX_LIVE_TRAIL_POINTS: z.coerce.number().int().positive().default(200),

  DEFAULT_AVERAGE_SPEED_KMH: z.coerce.number().positive().default(22),
  ARRIVING_SOON_RADIUS_METERS: z.coerce.number().positive().default(300),
  AT_PICKUP_RADIUS_METERS: z.coerce.number().positive().default(120),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment configuration:');
  console.error(JSON.stringify(parsed.error.flatten().fieldErrors, null, 2));
  process.exit(1);
}

export const env = {
  ...parsed.data,
  isProd: parsed.data.NODE_ENV === 'production',
  isDev: parsed.data.NODE_ENV === 'development',
  allowedOriginsList:
    parsed.data.ALLOWED_ORIGINS === '*'
      ? '*'
      : parsed.data.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
};

export type AppEnv = typeof env;
