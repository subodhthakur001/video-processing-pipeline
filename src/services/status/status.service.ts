import { eq } from 'drizzle-orm';
import { db } from '../../config/database';
import { redis } from '../../config/redis';
import { videos } from '../../db/schema';

const CACHE_TTL_SECONDS = 10;

export async function getVideoStatus(videoId: string) {
  const cacheKey = `status:${videoId}`;
  const cached = await redis.get(cacheKey);

  if (cached) {
    return JSON.parse(cached) as object;
  }

  const [video] = await db.select().from(videos).where(eq(videos.id, videoId));
  if (!video) return null;

  const status = {
    videoId: video.id,
    status: video.status,
    percent: video.percent,
    cdnUrls: video.cdnUrls,
    error: video.errorMessage,
    createdAt: video.createdAt,
  };

  // Don't cache terminal states indefinitely — a short TTL is fine for polling
  await redis.setex(cacheKey, CACHE_TTL_SECONDS, JSON.stringify(status));
  return status;
}
