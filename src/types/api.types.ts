export interface UploadResponse {
  videoId: string;
  statusUrl: string;
}

export interface StatusResponse {
  videoId: string;
  status: string;
  percent: number | null;
  cdnUrls: Record<string, string> | null;
  error: string | null;
  createdAt: Date;
}
