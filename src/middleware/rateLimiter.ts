import type { Request, Response, NextFunction } from 'express';
import { redis } from '../config/redis';

const WINDOW_SECONDS = 60;
const MAX_REQUESTS = 100;

export async function rateLimiter(req: Request, res: Response, next: NextFunction) {
  const key = `rate:${req.ip}`;
  const current = await redis.incr(key);

  if (current === 1) {
    await redis.expire(key, WINDOW_SECONDS);
  }

  res.setHeader('X-RateLimit-Limit', String(MAX_REQUESTS));
  res.setHeader('X-RateLimit-Remaining', String(Math.max(0, MAX_REQUESTS - current)));

  if (current > MAX_REQUESTS) {
    res.status(429).json({ error: 'Too many requests — slow down' });
    return;
  }

  next();
}
