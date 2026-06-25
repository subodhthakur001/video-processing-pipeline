import { createWorker } from '../src/services/processing/worker';
import { logger } from '../src/utils/logger';

const worker = createWorker();

logger.info(
  { concurrency: worker.opts.concurrency },
  'Transcoder worker started — waiting for jobs',
);

async function shutdown() {
  logger.info('Shutting down worker gracefully...');
  await worker.close();
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
