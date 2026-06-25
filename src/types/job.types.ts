export type JobStatus = 'uploaded' | 'queued' | 'processing' | 'ready' | 'failed';

export interface VideoJob {
  videoId: string;
  rawS3Key: string;
  userId: string;
}
