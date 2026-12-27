import { execFile } from "node:child_process";
import path from "node:path";
import type { AppConfig } from "../config.js";

export interface HyperframesResult {
  code: number;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

export function hyperframesBinPath(config: AppConfig): string {
  return path.join(
    config.projectRoot,
    "node_modules",
    "hyperframes",
    "bin",
    "hyperframes.mjs",
  );
}

export function hyperframesEnv(config: AppConfig): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HYPERFRAMES_NO_TELEMETRY: "1",
    NO_COLOR: "1",
    CI: "1",
  };
  if (config.ffmpegPath && config.ffmpegPath !== "ffmpeg") {
    env.HYPERFRAMES_FFMPEG_PATH = config.ffmpegPath;
  }
  if (config.ffprobePath && config.ffprobePath !== "ffprobe") {
    env.HYPERFRAMES_FFPROBE_PATH = config.ffprobePath;
  }
  return env;
}

export function runHyperframes(
  config: AppConfig,
  args: string[],
  options: { cwd: string; timeoutMs?: number },
): Promise<HyperframesResult> {
  const timeout = options.timeoutMs ?? 15 * 60 * 1000;
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      [hyperframesBinPath(config), ...args],
      {
        cwd: options.cwd,
        env: hyperframesEnv(config),
        timeout,
        maxBuffer: 128 * 1024 * 1024,
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        const errorCode = error?.code;
        const code =
          typeof errorCode === "number" ? errorCode : error ? 1 : 0;
        resolve({
          code,
          stdout: String(stdout ?? ""),
          stderr: String(stderr ?? ""),
          timedOut: Boolean(
            error && (error as { killed?: boolean }).killed === true,
          ),
        });
      },
    );
  });
}

export function parseJsonFromCommand<T>(text: string): T {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("HyperFrames 未返回 JSON 结果");
  }
  return JSON.parse(text.slice(start, end + 1)) as T;
}
