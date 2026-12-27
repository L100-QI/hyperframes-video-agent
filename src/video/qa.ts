import { execFile } from "node:child_process";
import {
  access,
  mkdir,
  readFile,
  stat,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { probeDuration } from "../bailian/tts.js";
import type { AppConfig } from "../config.js";
import {
  MAX_TOTAL_SECONDS,
  MIN_TOTAL_SECONDS,
  buildTimeline,
  formatSeconds,
  readAudioManifest,
  type ShotTiming,
  type VideoTimeline,
} from "./timeline.js";
import {
  type Storyboard,
  validateStoryboard,
} from "./schema.js";

const execFileAsync = promisify(execFile);

export interface QaCheck {
  name: string;
  passed: boolean;
  detail: string;
}

export interface QaShot {
  id: string;
  kind: string;
  narration: string;
  startSeconds: number;
  durationSeconds: number;
  frame: string | null;
}

export interface QaMetrics {
  durationSeconds?: number;
  width?: number;
  height?: number;
  fps?: number;
  videoCodec?: string;
  audioCodec?: string;
  audioChannels?: number;
  sizeBytes?: number;
  meanVolumeDb?: number;
  maxVolumeDb?: number;
  totalFrames?: number;
}

export interface QaReport {
  passed: boolean;
  checkedAt: string;
  issues: string[];
  warnings: string[];
  checks: QaCheck[];
  metrics: QaMetrics;
  shots: QaShot[];
}

interface ProbeOutput {
  streams?: Array<{
    codec_type?: string;
    codec_name?: string;
    width?: number;
    height?: number;
    r_frame_rate?: string;
    channels?: number;
  }>;
  format?: { duration?: string; size?: string };
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function parseFps(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const [a, b] = value.split("/");
  const numerator = Number(a);
  const denominator = Number(b ?? "1");
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
    return undefined;
  }
  return numerator / denominator;
}

async function probeVideo(filePath: string, ffprobePath: string): Promise<ProbeOutput> {
  const { stdout } = await execFileAsync(
    ffprobePath,
    [
      "-v",
      "error",
      "-show_entries",
      "stream=codec_type,codec_name,width,height,r_frame_rate,channels:format=duration,size",
      "-of",
      "json",
      filePath,
    ],
    { timeout: 60_000, maxBuffer: 8 * 1024 * 1024, windowsHide: true },
  );
  return JSON.parse(stdout) as ProbeOutput;
}

async function detectVolume(
  filePath: string,
  ffmpegPath: string,
): Promise<{ mean?: number; max?: number }> {
  const { stderr } = await execFileAsync(
    ffmpegPath,
    [
      "-hide_banner",
      "-i",
      filePath,
      "-map",
      "0:a:0",
      "-af",
      "volumedetect",
      "-f",
      "null",
      "-",
    ],
    { timeout: 120_000, maxBuffer: 16 * 1024 * 1024, windowsHide: true },
  );
  const meanMatch = /mean_volume:\s*(-?[\d.]+)\s*dB/.exec(stderr);
  const maxMatch = /max_volume:\s*(-?[\d.]+)\s*dB/.exec(stderr);
  return {
    mean: meanMatch ? Number(meanMatch[1]) : undefined,
    max: maxMatch ? Number(maxMatch[1]) : undefined,
  };
}

async function extractShotFrame(
  finalPath: string,
  outputPath: string,
  seconds: number,
  ffmpegPath: string,
): Promise<void> {
  await execFileAsync(
    ffmpegPath,
    [
      "-y",
      "-v",
      "error",
      "-ss",
      seconds.toFixed(3),
      "-i",
      finalPath,
      "-frames:v",
      "1",
      outputPath,
    ],
    { timeout: 120_000, maxBuffer: 8 * 1024 * 1024, windowsHide: true },
  );
}

/**
 * Independently inspect the artifacts the agent produced. This gate does not
 * trust the agent's final message: it re-reads files, probes media and extracts
 * one frame per shot.
 */
export async function runVideoQa(
  jobDir: string,
  config: AppConfig,
  options: { write?: boolean } = {},
): Promise<QaReport> {
  const checks: QaCheck[] = [];
  const issues: string[] = [];
  const warnings: string[] = [];
  const metrics: QaMetrics = {};
  const shots: QaShot[] = [];
  let timeline: VideoTimeline | undefined;
  let storyboard: Storyboard | undefined;

  const addCheck = (name: string, passed: boolean, detail: string): void => {
    checks.push({ name, passed, detail });
    if (!passed) issues.push(`${name}: ${detail}`);
  };

  const storyboardPath = path.join(jobDir, "storyboard.json");
  const v1Path = path.join(jobDir, "storyboard.v1.json");
  const critiquePath = path.join(jobDir, "storyboard_critique.md");
  let v1: Storyboard | undefined;
  try {
    storyboard = validateStoryboard(
      JSON.parse(await readFile(storyboardPath, "utf8")),
    );
    addCheck("storyboard", true, "分镜定稿通过结构校验");
  } catch (error) {
    addCheck(
      "storyboard",
      false,
      `定稿缺失或无效：${error instanceof Error ? error.message : String(error)}`,
    );
  }
  try {
    v1 = validateStoryboard(
      JSON.parse(await readFile(v1Path, "utf8")),
    );
  } catch {
    v1 = undefined;
  }
  let critique = "";
  try {
    critique = (await readFile(critiquePath, "utf8")).trim();
  } catch {
    critique = "";
  }
  const changedFromV1 =
    storyboard !== undefined &&
    v1 !== undefined &&
    JSON.stringify(v1) !== JSON.stringify(storyboard);
  addCheck(
    "iteration_evidence",
    changedFromV1 && critique.length >= 40,
    changedFromV1
      ? critique.length >= 40
        ? "已保留不同的 v1 与定稿，并有评审批注"
        : "已保留 v1，但缺少不少于 40 字的 storyboard_critique.md"
      : "缺少可比较的 storyboard.v1.json，或 v1 与定稿完全相同",
  );

  const manifestPath = path.join(jobDir, "audio-manifest.json");
  try {
    const manifest = await readAudioManifest(manifestPath);
    if (storyboard) {
      timeline = await buildTimeline(
        storyboard,
        manifest,
        manifestPath,
        path.join(jobDir, "project"),
      );
      warnings.push(...timeline.warnings);
      let durationsMatch = true;
      for (const timing of timeline.shots) {
        const audioPath = path.join(jobDir, "project", timing.audioFile);
        try {
          const actual = await probeDuration(audioPath, config.ffprobePath);
          if (Math.abs(actual - timing.audioDurationSeconds) > 0.04) {
            durationsMatch = false;
            issues.push(
              `${timing.shot.id} 音频实测 ${actual.toFixed(3)} 秒，与清单 ${timing.audioDurationSeconds.toFixed(3)} 秒不符`,
            );
          }
          shots.push({
            id: timing.shot.id,
            kind: timing.shot.kind,
            narration: timing.shot.narration,
            startSeconds: Number(timing.startSeconds.toFixed(3)),
            durationSeconds: Number(timing.durationSeconds.toFixed(3)),
            frame: null,
          });
        } catch (error) {
          durationsMatch = false;
          issues.push(
            `${timing.shot.id} 配音文件不可读：${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
      addCheck(
        "audio_manifest",
        durationsMatch,
        durationsMatch
          ? `四个配音文件存在，实测时长与清单一致（语音合计 ${manifest.shots.reduce((sum, shot) => sum + shot.durationSeconds, 0).toFixed(3)} 秒）`
          : "配音文件缺失或时长与清单不一致",
      );
    }
  } catch (error) {
    addCheck(
      "audio_manifest",
      false,
      `配音清单或时间轴无效：${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const finalPath = path.join(jobDir, "output", "final.mp4");
  if (!timeline) {
    addCheck("duration_target", false, "无法计算时间轴，不能判断 15–25 秒目标");
    addCheck("media", false, "缺少可验证的时间轴与成片");
  } else {
    addCheck(
      "duration_target",
      timeline.totalSeconds >= MIN_TOTAL_SECONDS &&
        timeline.totalSeconds <= MAX_TOTAL_SECONDS,
      `时间轴为 ${timeline.totalSeconds.toFixed(3)} 秒，目标 ${MIN_TOTAL_SECONDS}–${MAX_TOTAL_SECONDS} 秒`,
    );
    metrics.totalFrames = timeline.totalFrames;
  }

  if (!(await exists(finalPath))) {
    addCheck("video_output", false, "缺少 output/final.mp4");
  } else {
    try {
      const info = await stat(finalPath);
      metrics.sizeBytes = info.size;
      addCheck("video_output", info.size > 10_000, `最终 MP4 存在，${info.size} 字节`);

      const probe = await probeVideo(finalPath, config.ffprobePath);
      const videoStream = probe.streams?.find((stream) => stream.codec_type === "video");
      const audioStream = probe.streams?.find((stream) => stream.codec_type === "audio");
      const duration = Number(probe.format?.duration ?? NaN);
      const fps = parseFps(videoStream?.r_frame_rate);
      metrics.durationSeconds = Number.isFinite(duration) ? duration : undefined;
      metrics.width = videoStream?.width;
      metrics.height = videoStream?.height;
      metrics.videoCodec = videoStream?.codec_name;
      metrics.audioCodec = audioStream?.codec_name;
      metrics.audioChannels = audioStream?.channels;
      metrics.fps = fps;

      const resolutionOk =
        (videoStream?.width ?? 0) >= 1280 &&
        (videoStream?.height ?? 0) >= 720 &&
        Math.abs((videoStream?.width ?? 0) / (videoStream?.height ?? 1) - 16 / 9) <
          0.02;
      addCheck(
        "resolution",
        resolutionOk,
        `视频流 ${videoStream?.width ?? "?"}×${videoStream?.height ?? "?"}，要求至少 1280×720 且 16:9`,
      );
      addCheck(
        "video_codec",
        videoStream?.codec_name === "h264",
        `视频编码 ${videoStream?.codec_name ?? "缺失"}，要求 h264`,
      );
      addCheck(
        "fps",
        fps !== undefined && Math.abs(fps - 30) < 0.02,
        `帧率 ${fps?.toFixed(3) ?? "?"}，要求 30fps`,
      );
      addCheck(
        "audio_stream",
        Boolean(audioStream),
        audioStream
          ? `音轨 ${audioStream.codec_name ?? "?"}，${audioStream.channels ?? "?"} 声道`
          : "成片缺少音轨",
      );
      const durationMatches =
        timeline !== undefined &&
        Number.isFinite(duration) &&
        Math.abs(duration - timeline.totalSeconds) <= 0.12;
      addCheck(
        "video_duration",
        durationMatches,
        timeline
          ? `MP4 实际 ${Number.isFinite(duration) ? duration.toFixed(3) : "?"} 秒，时间轴 ${timeline.totalSeconds.toFixed(3)} 秒`
          : "无法比对时长",
      );
      if (timeline) {
        addCheck(
          "final_in_range",
          Number.isFinite(duration) &&
            duration >= MIN_TOTAL_SECONDS &&
            duration <= MAX_TOTAL_SECONDS + 0.05,
          `成片实际 ${Number.isFinite(duration) ? duration.toFixed(3) : "?"} 秒，目标 ${MIN_TOTAL_SECONDS}–${MAX_TOTAL_SECONDS} 秒`,
        );
      }

      if (audioStream) {
        try {
          const volume = await detectVolume(finalPath, config.ffmpegPath);
          metrics.meanVolumeDb = volume.mean;
          metrics.maxVolumeDb = volume.max;
          addCheck(
            "audio_signal",
            volume.max !== undefined &&
              volume.max > -50 &&
              volume.mean !== undefined &&
              volume.mean > -60,
            `音轨音量 mean=${volume.mean ?? "?"} dB，max=${volume.max ?? "?"} dB（非静音）`,
          );
        } catch (error) {
          addCheck(
            "audio_signal",
            false,
            `无法检测音轨音量：${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }

      if (timeline) {
        const framesDir = path.join(jobDir, "output", "frames");
        await mkdir(framesDir, { recursive: true });
        for (const [index, timing] of timeline.shots.entries()) {
          const framePath = path.join(
            framesDir,
            `${String(index + 1).padStart(2, "0")}.png`,
          );
          const frameAt =
            timing.startSeconds +
            Math.max(
              0.1,
              Math.min(timing.durationSeconds * 0.78, timing.durationSeconds - 0.3),
            );
          try {
            await extractShotFrame(
              finalPath,
              framePath,
              frameAt,
              config.ffmpegPath,
            );
            const frameStat = await stat(framePath);
            shots[index]!.frame = `output/frames/${String(index + 1).padStart(2, "0")}.png`;
            if (frameStat.size < 1_000) {
              issues.push(`${timing.shot.id} 抽帧文件过小`);
            }
          } catch (error) {
            issues.push(
              `${timing.shot.id} 抽帧失败：${error instanceof Error ? error.message : String(error)}`,
            );
          }
        }
        const framesOk =
          shots.length === 4 &&
          shots.every((shot) => shot.frame !== null) &&
          !issues.some((issue) => issue.includes("抽帧"));
        addCheck(
          "shot_frames",
          framesOk,
          framesOk ? "四个镜头均已抽帧，等待人工查看" : "未能为四个镜头全部抽帧",
        );
      }
    } catch (error) {
      addCheck(
        "media",
        false,
        `ffprobe 或抽帧失败：${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  const report: QaReport = {
    passed: issues.length === 0,
    checkedAt: new Date().toISOString(),
    issues,
    warnings,
    checks,
    metrics,
    shots,
  };
  if (options.write !== false) {
    await writeFile(
      path.join(jobDir, "qa-report.json"),
      `${JSON.stringify(report, null, 2)}\n`,
      "utf8",
    );
  }
  return report;
}

export function formatQaSummary(report: QaReport): string {
  const m = report.metrics;
  return [
    `${report.passed ? "验收通过" : "验收未通过"}`,
    `时长 ${m.durationSeconds !== undefined ? formatSeconds(m.durationSeconds) : "?"}s`,
    `分辨率 ${m.width ?? "?"}×${m.height ?? "?"}`,
    `帧率 ${m.fps?.toFixed(2) ?? "?"}fps`,
    `视频 ${m.videoCodec ?? "?"}`,
    `音频 ${m.audioCodec ?? "?"}（${m.audioChannels ?? "?"}声道）`,
    `音量 mean ${m.meanVolumeDb ?? "?"} dB / max ${m.maxVolumeDb ?? "?"} dB`,
  ].join(" · ");
}
