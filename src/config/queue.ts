import { Queue } from 'bullmq';
import { redis } from './redis';
import type { VideoJob } from '../types/job.types';

export const transcodeQueue = new Queue<VideoJob>('transcode', {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 500 },
  },
});
