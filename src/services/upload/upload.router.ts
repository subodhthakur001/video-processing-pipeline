import { Router } from 'express';
import type { Request, Response, NextFunction } from 'express';
import { authMiddleware } from '../../middleware/auth';
import { rateLimiter } from '../../middleware/rateLimiter';
import { handleUpload } from './upload.service';

export const uploadRouter = Router();

uploadRouter.post(
  '/upload',
  rateLimiter,
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as Request & { userId: string }).userId;
      const { videoId } = await handleUpload(req, userId);
      res.status(202).json({
        videoId,
        statusUrl: `/videos/${videoId}/status`,
      });
    } catch (err) {
      next(err);
    }
  },
);
