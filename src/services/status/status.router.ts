import { Router } from 'express';
import type { Request, Response } from 'express';
import { getVideoStatus } from './status.service';

export const statusRouter = Router();

statusRouter.get('/videos/:id/status', async (req: Request, res: Response) => {
  const { id } = req.params;
  const status = await getVideoStatus(id!);

  if (!status) {
    res.status(404).json({ error: 'Video not found' });
    return;
  }

  res.json(status);
});
