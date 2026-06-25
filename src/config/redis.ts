import { Redis } from 'ioredis';
import { env } from './env';

// maxRetriesPerRequest: null is required by BullMQ
export const redis = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
});
