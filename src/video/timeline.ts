import { access, readFile } from "node:fs/promises";
import path from "node:path";
import type { Storyboard, StoryboardShot } from "./schema.js";

export const VIDEO_FPS = 30;
export const LEAD_FRAMES = 5;
export const TAIL_FRAMES = 11;
export const MIN_TOTAL_SECONDS = 15;
export const MAX_TOTAL_SECONDS = 25;

export interface AudioManifestShot {
  id: string;
  text: string;
  audioFile: string;
  durationSeconds: number;
  characters?: number;
  model?: string;
  voice?: string;
}

export interface AudioManifest {
  title?: string;
  model?: string;
  voice?: string;
  totalSpeechSeconds?: number;
  shots: AudioManifestShot[];
}

export interface ShotTiming {
  shot: StoryboardShot;
  audioFile: string;
  startFrame: number;
  durationFrames: number;
  audioStartFrame: number;
  startSeconds: number;
  durationSeconds: number;
  audioStartSeconds: number;
  audioDurationSeconds: number;
}

export interface VideoTimeline {
  fps: number;
  totalFrames: number;
  totalSeconds: number;
  shots: ShotTiming[];
  warnings: string[];
}

export function frameToSeconds(frame: number, fps = VIDEO_FPS): number {
  return frame / fps;
}

export function formatSeconds(seconds: number): string {
  return String(Number(seconds.toFixed(6)));
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function readAudioManifest(
  manifestPath: string,
): Promise<AudioManifest> {
  const manifest = JSON.parse(
    await readFile(manifestPath, "utf8"),
  ) as AudioManifest;
  if (!Array.isArray(manifest.shots)) {
    throw new Error("音频清单缺少 shots 数组");
  }
  return manifest;
}

export async function buildTimeline(
  storyboard: Storyboard,
  audioManifest: AudioManifest,
  manifestPath: string,
  projectRoot: string,
): Promise<VideoTimeline> {
  const byId = new Map(audioManifest.shots.map((shot) => [shot.id, shot]));
  const warnings: string[] = [];
  let frameCursor = 0;
  const shots: ShotTiming[] = [];

  for (const shot of storyboard.shots) {
    const audio = byId.get(shot.id);
    if (!audio) throw new Error(`音频清单缺少 ${shot.id}`);
    if (audio.text !== shot.narration) {
      throw new Error(
        `${shot.id} 的配音文本与分镜 narration 不一致，请重新合成该镜配音`,
      );
    }
    if (!Number.isFinite(audio.durationSeconds) || audio.durationSeconds <= 0) {
      throw new Error(`${shot.id} 的配音时长无效`);
    }
    const absoluteAudio = path.resolve(
      path.dirname(manifestPath),
      audio.audioFile,
    );
    if (!(await exists(absoluteAudio))) {
      throw new Error(`${shot.id} 的音频文件不存在：${absoluteAudio}`);
    }
    const relativeAudio = path
      .relative(projectRoot, absoluteAudio)
      .replaceAll("\\", "/");
    if (relativeAudio.startsWith("..")) {
      throw new Error(`${shot.id} 的音频文件必须位于 HyperFrames 项目内`);
    }

    const audioFrames = Math.ceil(audio.durationSeconds * VIDEO_FPS - 1e-6);
    const durationFrames = LEAD_FRAMES + audioFrames + TAIL_FRAMES;
    const startFrame = frameCursor;
    const audioStartFrame = startFrame + LEAD_FRAMES;
    shots.push({
      shot,
      audioFile: relativeAudio,
      startFrame,
      durationFrames,
      audioStartFrame,
      startSeconds: frameToSeconds(startFrame),
      durationSeconds: frameToSeconds(durationFrames),
      audioStartSeconds: frameToSeconds(audioStartFrame),
      audioDurationSeconds: audio.durationSeconds,
    });
    frameCursor += durationFrames;
  }

  const totalSeconds = frameToSeconds(frameCursor);
  if (totalSeconds < MIN_TOTAL_SECONDS) {
    warnings.push(
      `成片总时长 ${totalSeconds.toFixed(2)} 秒，低于 ${MIN_TOTAL_SECONDS} 秒目标`,
    );
  }
  if (totalSeconds > MAX_TOTAL_SECONDS) {
    warnings.push(
      `成片总时长 ${totalSeconds.toFixed(2)} 秒，超过 ${MAX_TOTAL_SECONDS} 秒目标`,
    );
  }
  return {
    fps: VIDEO_FPS,
    totalFrames: frameCursor,
    totalSeconds,
    shots,
    warnings,
  };
}
