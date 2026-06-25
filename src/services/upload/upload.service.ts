import type { Request } from 'express';
import busboy from 'busboy';
import { randomUUID } from 'crypto';
import { db } from '../../config/database';
import { transcodeQueue } from '../../config/queue';
import { videos } from '../../db/schema';
import { uploadRawVideo } from '../storage/storage.service';
import { logger } from '../../utils/logger';
import { uploadCounter } from '../../utils/metrics';

export function handleUpload(req: Request, userId: string): Promise<{ videoId: string }> {
  return new Promise((resolve, reject) => {
    const bb = busboy({ headers: req.headers });
    const videoId = randomUUID();
    let handled = false;

    bb.on('file', (fieldname, stream, info) => {
      if (fieldname !== 'video') {
        stream.resume(); // drain and discard unexpected fields
        return;
      }

      handled = true;
      const { mimeType, filename } = info;

      if (!mimeType.startsWith('video/')) {
        stream.destroy();
        reject(new Error(`Unsupported file type: ${mimeType}. Only video files are accepted.`));
        return;
      }

      uploadRawVideo(videoId, stream, mimeType)
        .then(async (rawS3Key) => {
          await db.insert(videos).values({
            id: videoId,
            userId,
            status: 'queued',
            rawS3Key,
            originalFilename: filename,
          });

          await transcodeQueue.add('transcode', { videoId, rawS3Key, userId });

          uploadCounter.inc({ status: 'success' });
          logger.info({ videoId, userId, filename }, 'Video uploaded and queued for transcoding');
          resolve({ videoId });
        })
        .catch((err: Error) => {
          uploadCounter.inc({ status: 'error' });
          logger.error({ err, videoId }, 'Upload pipeline failed');
          reject(err);
        });
    });

    bb.on('error', reject);
    bb.on('finish', () => {
      if (!handled) reject(new Error('No "video" field found in the multipart form'));
    });

    req.pipe(bb);
  });
}
