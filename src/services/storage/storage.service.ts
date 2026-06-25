import { PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createReadStream } from 'fs';
import type { Readable } from 'stream';
import { s3Client } from '../../config/storage';
import { env } from '../../config/env';

export async function uploadRawVideo(
  videoId: string,
  stream: Readable,
  contentType: string,
): Promise<string> {
  const key = `raw/${videoId}/original`;
  await s3Client.send(new PutObjectCommand({
    Bucket: env.S3_BUCKET_RAW,
    Key: key,
    Body: stream,
    ContentType: contentType,
  }));
  return key;
}

export async function uploadProcessedVideo(
  videoId: string,
  profile: string,
  filePath: string,
): Promise<string> {
  const key = `processed/${videoId}/${profile}.mp4`;
  await s3Client.send(new PutObjectCommand({
    Bucket: env.S3_BUCKET_PROCESSED,
    Key: key,
    Body: createReadStream(filePath),
    ContentType: 'video/mp4',
  }));
  return key;
}

export async function getPresignedDownloadUrl(bucket: string, key: string): Promise<string> {
  return getSignedUrl(
    s3Client,
    new GetObjectCommand({ Bucket: bucket, Key: key }),
    { expiresIn: 3600 },
  );
}

export async function getRawVideoStream(key: string): Promise<Readable> {
  const response = await s3Client.send(new GetObjectCommand({
    Bucket: env.S3_BUCKET_RAW,
    Key: key,
  }));
  return response.Body as Readable;
}
