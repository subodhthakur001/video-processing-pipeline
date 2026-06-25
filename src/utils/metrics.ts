import { Registry, Counter, Histogram, Gauge } from 'prom-client';

export const register = new Registry();

export const uploadCounter = new Counter({
  name: 'video_uploads_total',
  help: 'Total number of video uploads',
  labelNames: ['status'],
  registers: [register],
});

export const processingDuration = new Histogram({
  name: 'video_processing_duration_seconds',
  help: 'Time spent transcoding videos per output profile',
  labelNames: ['profile'],
  buckets: [30, 60, 120, 300, 600, 1200],
  registers: [register],
});

export const queueDepth = new Gauge({
  name: 'transcode_queue_depth',
  help: 'Number of jobs waiting in the transcode queue',
  registers: [register],
});

export const activeWorkers = new Gauge({
  name: 'active_transcoding_workers',
  help: 'Number of currently active transcoding workers',
  registers: [register],
});
