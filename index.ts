import express from 'express';
import { env } from './src/config/env';
import { uploadRouter } from './src/services/upload/upload.router';
import { statusRouter } from './src/services/status/status.router';
import { errorHandler } from './src/middleware/errorHandler';
import { requestLogger } from './src/middleware/requestLogger';
import { register } from './src/utils/metrics';
import { logger } from './src/utils/logger';

const app = express();

app.use(requestLogger);
app.use(express.json());

app.use(uploadRouter);
app.use(statusRouter);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Prometheus metrics endpoint — scrape with a Prometheus instance
app.get('/metrics', async (_req, res) => {
  res.set('Content-Type', register.contentType);
  res.send(await register.metrics());
});

app.use(errorHandler);

app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'API server started');
});
