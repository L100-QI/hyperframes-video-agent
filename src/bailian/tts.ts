import { execFile } from "node:child_process";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import {
  type AppConfig,
  safeProviderMessage,
} from "../config.js";

const execFileAsync = promisify(execFile);

export interface SynthesizeSpeechOptions {
  text: string;
  outputPath: string;
  voice?: string;
  model?: string;
  config: AppConfig;
}

export interface SpeechResult {
  path: string;
  durationSeconds: number;
  characters: number;
  model: string;
  voice: string;
  requestId: string;
}

interface TtsResponse {
  output?: {
    audio?: { url?: string; id?: string };
    finish_reason?: string;
  };
  usage?: { characters?: number };
  request_id?: string;
  code?: string;
  message?: string;
}

export function ttsEndpoint(config: AppConfig): string {
  return `https://${config.workspaceId}.${config.ttsRegion}.maas.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer`;
}

export async function probeDuration(
  filePath: string,
  ffprobePath: string,
): Promise<number> {
  const { stdout } = await execFileAsync(
    ffprobePath,
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      filePath,
    ],
    { timeout: 30_000, windowsHide: true },
  );
  const duration = Number.parseFloat(stdout.trim());
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error("ffprobe 未返回有效的音频时长");
  }
  return duration;
}

export async function synthesizeSpeech(
  options: SynthesizeSpeechOptions,
): Promise<SpeechResult> {
  const { text, outputPath, config } = options;
  const voice = options.voice ?? config.ttsVoice;
  const model = options.model ?? config.ttsModel;

  if (!text.trim()) throw new Error("TTS 文本不能为空");
  if (!config.dashscopeApiKey) throw new Error("缺少本地配置 DASHSCOPE_API_KEY");
  if (!config.workspaceId) throw new Error("缺少本地配置 DASHSCOPE_WORKSPACE_ID");

  const response = await fetch(ttsEndpoint(config), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.dashscopeApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      input: {
        text,
        voice,
        format: "mp3",
        sample_rate: 24000,
      },
    }),
    signal: AbortSignal.timeout(180_000),
  });

  const raw = await response.text();
  let data: TtsResponse;
  try {
    data = JSON.parse(raw) as TtsResponse;
  } catch {
    throw new Error(
      `百炼 TTS 返回了无法解析的内容（HTTP ${response.status}）`,
    );
  }

  if (!response.ok) {
    throw new Error(
      `百炼 TTS 请求失败（HTTP ${response.status}）: ${safeProviderMessage(raw)}`,
    );
  }

  const audioUrl = data.output?.audio?.url;
  if (!audioUrl) {
    throw new Error(
      `百炼 TTS 未返回音频地址: ${safeProviderMessage(raw) || "响应缺少 output.audio.url"}`,
    );
  }

  const audioResponse = await fetch(audioUrl, {
    signal: AbortSignal.timeout(120_000),
  });
  if (!audioResponse.ok) {
    throw new Error(`下载百炼 TTS 音频失败（HTTP ${audioResponse.status}）`);
  }
  const audioBytes = Buffer.from(await audioResponse.arrayBuffer());
  if (audioBytes.length === 0) throw new Error("百炼 TTS 返回了空音频");

  await mkdir(path.dirname(outputPath), { recursive: true });
  const partialPath = `${outputPath}.part`;
  try {
    await writeFile(partialPath, audioBytes);
    await rename(partialPath, outputPath);
  } catch (error) {
    await rm(partialPath, { force: true }).catch(() => undefined);
    throw error;
  }

  const durationSeconds = await probeDuration(outputPath, config.ffprobePath);
  return {
    path: outputPath,
    durationSeconds,
    characters: data.usage?.characters ?? text.length,
    model,
    voice,
    requestId: data.request_id ?? "",
  };
}
