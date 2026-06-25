import { Worker } from 'bullmq';
import type { Job } from 'bullmq';
import { rmSync } from 'fs';
import { join } from 'path';
import { eq } from 'drizzle-orm';
import { redis } from '../../config/redis';
import { db } from '../../config/database';
import { videos } from '../../db/schema';
import { env } from '../../config/env';
import type { VideoJob } from '../../types/job.types';
import { OUTPUT_PROFILES } from './profiles';
import { transcodeVideo, downloadToTemp } from './transcoder';
import { getRawVideoStream, uploadProcessedVideo, getPresignedDownloadUrl } from '../storage/storage.service';
import { logger } from '../../utils/logger';
import { processingDuration, activeWorkers } from '../../utils/metrics';

export function createWorker() {
  const worker = new Worker<VideoJob>(
    'transcode',
    async (job: Job<VideoJob>) => {
      const { videoId, rawS3Key } = job.data;
      const tempDir = join(env.TEMP_DIR, videoId);

      activeWorkers.inc();
      logger.info({ videoId, jobId: job.id }, 'Transcoding job started');

      try {
        await db.update(videos)
          .set({ status: 'processing', percent: 0, updatedAt: new Date() })
          .where(eq(videos.id, videoId));

        const rawStream = await getRawVideoStream(rawS3Key);
        const inputPath = await downloadToTemp(rawStream, tempDir, videoId);

        const cdnUrls: Record<string, string> = {};

        for (let i = 0; i < OUTPUT_PROFILES.length; i++) {
          const profile = OUTPUT_PROFILES[i]!;
          const profileStart = Date.now();

          const outputPath = await transcodeVideo(
            inputPath,
            tempDir,
            profile,
            (profilePercent) => {
              // overall percent = completed profiles + current profile progress
              const overall = Math.round(
                ((i + profilePercent / 100) / OUTPUT_PROFILES.length) * 100,
              );
              void job.updateProgress(overall);
            },
          );

          processingDuration.observe(
            { profile: profile.name },
            (Date.now() - profileStart) / 1000,
          );

          const s3Key = await uploadProcessedVideo(videoId, profile.name, outputPath);
          cdnUrls[profile.name] = await getPresignedDownloadUrl(env.S3_BUCKET_PROCESSED, s3Key);
        }

        await db.update(videos)
          .set({ status: 'ready', percent: 100, cdnUrls, processedAt: new Date(), updatedAt: new Date() })
          .where(eq(videos.id, videoId));

        await redis.del(`status:${videoId}`);
        logger.info({ videoId }, 'Transcoding job completed');
      } catch (err) {
        logger.error({ err, videoId }, 'Transcoding job failed');
        await db.update(videos)
          .set({ status: 'failed', errorMessage: (err as Error).message, updatedAt: new Date() })
          .where(eq(videos.id, videoId));
        await redis.del(`status:${videoId}`);
        throw err;
      } finally {
        rmSync(tempDir, { recursive: true, force: true });
        activeWorkers.dec();
      }
    },
    {
      connection: redis,
      concurrency: env.WORKER_CONCURRENCY,
    },
  );

  worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err }, 'Job permanently failed after all retries');
  });

  return worker;
}
