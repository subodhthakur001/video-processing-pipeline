export interface OutputProfile {
  name: string;
  width: number;
  height: number;
  videoBitrate: string;
  audioBitrate: string;
}

// Profiles are ordered from lowest to highest quality.
// Workers transcode all profiles for every uploaded video.
export const OUTPUT_PROFILES: OutputProfile[] = [
  { name: '360p',  width: 640,  height: 360,  videoBitrate: '800k',   audioBitrate: '96k'  },
  { name: '720p',  width: 1280, height: 720,  videoBitrate: '2500k',  audioBitrate: '128k' },
  { name: '1080p', width: 1920, height: 1080, videoBitrate: '5000k',  audioBitrate: '192k' },
  { name: '4k',    width: 3840, height: 2160, videoBitrate: '20000k', audioBitrate: '256k' },
];
