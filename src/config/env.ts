import { z } from 'zod';

const envSchema = z.object({
  PORT: z.string().default('8000').transform(Number),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),

  DATABASE_URL: z.string().default('postgresql://postgres:postgres@localhost:5432/video_pipeline'),

  REDIS_URL: z.string().default('redis://localhost:6379'),

  S3_ENDPOINT: z.string().default('http://localhost:9000'),
  S3_ACCESS_KEY: z.string().default('minioadmin'),
  S3_SECRET_KEY: z.string().default('minioadmin'),
  S3_BUCKET_RAW: z.string().default('raw-videos'),
  S3_BUCKET_PROCESSED: z.string().default('processed-videos'),
  S3_REGION: z.string().default('us-east-1'),

  JWT_SECRET: z.string().default('dev-secret-change-in-production'),

  WORKER_CONCURRENCY: z.string().default('2').transform(Number),
  TEMP_DIR: z.string().default('/tmp/video-processing'),
});

export const env = envSchema.parse(process.env);
export type Env = z.infer<typeof envSchema>;
