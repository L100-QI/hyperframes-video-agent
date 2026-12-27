import "dotenv/config";
import path from "node:path";

export interface AppConfig {
  projectRoot: string;
  runsDir: string;
  dashscopeApiKey: string;
  workspaceId: string;
  textBaseUrl: string;
  textModel: string;
  ttsModel: string;
  ttsVoice: string;
  ttsRegion: string;
  ffmpegPath: string;
  ffprobePath: string;
  port: number;
}

function env(name: string, fallback = ""): string {
  return (process.env[name] ?? fallback).trim();
}

export function loadConfig(): AppConfig {
  const projectRoot = path.resolve(import.meta.dirname, "..");
  const port = Number.parseInt(env("PORT", "4317"), 10);

  return {
    projectRoot,
    runsDir: path.join(projectRoot, "runs"),
    dashscopeApiKey: env("DASHSCOPE_API_KEY"),
    workspaceId: env("DASHSCOPE_WORKSPACE_ID"),
    textBaseUrl: env(
      "BAILIAN_TEXT_BASE_URL",
      "https://dashscope.aliyuncs.com/compatible-mode/v1",
    ).replace(/\/+$/, ""),
    textModel: env("BAILIAN_TEXT_MODEL", "qwen3.8-flash"),
    ttsModel: env("BAILIAN_TTS_MODEL", "cosyvoice-v2"),
    ttsVoice: env("BAILIAN_TTS_VOICE", "longxiaochun_v2"),
    ttsRegion: env("BAILIAN_TTS_REGION", "cn-beijing"),
    ffmpegPath: env("HYPERFRAMES_FFMPEG_PATH", "ffmpeg"),
    ffprobePath: env("HYPERFRAMES_FFPROBE_PATH", "ffprobe"),
    port: Number.isFinite(port) ? port : 4317,
  };
}

export function missingBailianConfig(config: AppConfig): string[] {
  const missing: string[] = [];
  if (!config.dashscopeApiKey) missing.push("DASHSCOPE_API_KEY");
  if (!config.workspaceId) missing.push("DASHSCOPE_WORKSPACE_ID");
  return missing;
}

/** Keep provider errors useful without echoing a possibly large response body. */
export function safeProviderMessage(rawBody: string): string {
  const compact = rawBody.replace(/\s+/g, " ").trim();
  try {
    const parsed = JSON.parse(rawBody) as {
      error?: { message?: string; code?: string };
      message?: string;
      code?: string;
    };
    const message = parsed.error?.message ?? parsed.message ?? "";
    const code = parsed.error?.code ?? parsed.code ?? "";
    if (message) {
      return [code, message].filter(Boolean).join(": ").slice(0, 500);
    }
  } catch {
    // Fall through to a clipped plain-text message.
  }
  return compact.slice(0, 500);
}
