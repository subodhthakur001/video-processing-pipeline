import ffmpeg from 'fluent-ffmpeg';
import { mkdirSync, createWriteStream } from 'fs';
import { join } from 'path';
import { pipeline } from 'stream/promises';
import type { Readable } from 'stream';
import type { OutputProfile } from './profiles';
import { logger } from '../../utils/logger';

export function transcodeVideo(
  inputPath: string,
  outputDir: string,
  profile: OutputProfile,
  onProgress: (percent: number) => void,
): Promise<string> {
  const outputPath = join(outputDir, `${profile.name}.mp4`);

  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .videoCodec('libx264')
      .audioCodec('aac')
      .size(`${profile.width}x${profile.height}`)
      .videoBitrate(profile.videoBitrate)
      .audioBitrate(profile.audioBitrate)
      .outputOptions([
        '-preset fast',
        '-movflags +faststart', // puts metadata at front so video plays while still downloading
        '-pix_fmt yuv420p',
      ])
      .output(outputPath)
      .on('progress', (progress) => {
        onProgress(Math.round(progress.percent ?? 0));
      })
      .on('end', () => {
        logger.debug({ profile: profile.name, outputPath }, 'Profile transcoded');
        resolve(outputPath);
      })
      .on('error', (err) => {
        logger.error({ err, profile: profile.name }, 'FFmpeg error');
        reject(err);
      })
      .run();
  });
}

export async function downloadToTemp(
  stream: Readable,
  tempDir: string,
  videoId: string,
): Promise<string> {
  mkdirSync(tempDir, { recursive: true });
  const inputPath = join(tempDir, `${videoId}.input`);
  await pipeline(stream, createWriteStream(inputPath));
  return inputPath;
}
