import type { Request, Response, NextFunction } from 'express';
import { jwtVerify } from 'jose';
import { env } from '../config/env';

const secret = new TextEncoder().encode(env.JWT_SECRET);

export async function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing or invalid authorization header' });
    return;
  }

  try {
    const token = authHeader.slice(7);
    const { payload } = await jwtVerify(token, secret);
    (req as Request & { userId: string }).userId = payload.sub as string;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}
