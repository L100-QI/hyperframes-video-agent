import { access, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { synthesizeSpeech } from "../bailian/tts.js";
import type { AppConfig } from "../config.js";
import { validateStoryboard } from "./schema.js";
import {
  MAX_TOTAL_SECONDS,
  MIN_TOTAL_SECONDS,
  type AudioManifest,
  type AudioManifestShot,
} from "./timeline.js";

export interface NarrationResult {
  manifest: AudioManifest;
  manifestPath: string;
  warnings: string[];
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Synthesize the final storyboard's four narration lines. Unchanged lines that
 * already have valid audio are reused, so revising one sentence does not pay
 * for the other three again.
 */
export async function synthesizeStoryboardNarration(options: {
  storyboard: unknown;
  jobDir: string;
  config: AppConfig;
  onProgress?: (message: string) => void | Promise<void>;
}): Promise<NarrationResult> {
  const { jobDir, config } = options;
  const storyboard = validateStoryboard(options.storyboard);
  const manifestPath = path.join(jobDir, "audio-manifest.json");
  const progress = options.onProgress ?? (() => undefined);

  let previous: AudioManifest | undefined;
  if (await exists(manifestPath)) {
    try {
      previous = JSON.parse(
        await readFile(manifestPath, "utf8"),
      ) as AudioManifest;
    } catch {
      previous = undefined;
    }
  }
  const previousByShot = new Map(
    (previous?.shots ?? []).map((shot) => [shot.id, shot]),
  );
  const shots: AudioManifestShot[] = [];
  let changed = 0;

  for (const shot of storyboard.shots) {
    const audioFile = `project/assets/audio/${shot.id}.mp3`;
    const absoluteAudio = path.join(jobDir, audioFile);
    const cached = previousByShot.get(shot.id);
    if (
      cached &&
      cached.text === shot.narration &&
      cached.audioFile === audioFile &&
      cached.model === config.ttsModel &&
      cached.voice === config.ttsVoice &&
      cached.durationSeconds > 0 &&
      (await exists(absoluteAudio))
    ) {
      shots.push(cached);
      await progress(
        `${shot.id} 复用已有音色与文案的配音（${cached.durationSeconds.toFixed(3)} 秒）`,
      );
      continue;
    }

    await progress(`${shot.id} 调用百炼 TTS 合成（${shot.narration}）`);
    const result = await synthesizeSpeech({
      text: shot.narration,
      outputPath: absoluteAudio,
      config,
    });
    shots.push({
      id: shot.id,
      text: shot.narration,
      audioFile,
      durationSeconds: Number(result.durationSeconds.toFixed(6)),
      characters: result.characters,
      model: result.model,
      voice: result.voice,
    });
    changed += 1;
    await progress(
      `${shot.id} 配音完成：${result.durationSeconds.toFixed(3)} 秒，${result.characters} 字符`,
    );

    const partial: AudioManifest = {
      title: storyboard.title,
      model: config.ttsModel,
      voice: config.ttsVoice,
      shots,
      totalSpeechSeconds: Number(
        shots.reduce((sum, item) => sum + item.durationSeconds, 0).toFixed(6),
      ),
    };
    await writeFile(
      manifestPath,
      `${JSON.stringify(partial, null, 2)}\n`,
      "utf8",
    );
  }

  // Add up to the frame-rounded duration that the renderer will use.
  // This mirrors buildTimeline's LEAD+audio+TAIL frames.
  const totalSeconds =
    (shots.reduce(
      (sum, shot) =>
        sum + 5 + Math.ceil(shot.durationSeconds * 30 - 1e-6) + 11,
      0,
    ) /
      30);
  const warnings: string[] = [];
  if (totalSeconds < MIN_TOTAL_SECONDS) {
    warnings.push(
      `预计成片 ${totalSeconds.toFixed(2)} 秒，低于 ${MIN_TOTAL_SECONDS} 秒目标；请扩写旁白或重新合成，不要拉空白。`,
    );
  }
  if (totalSeconds > MAX_TOTAL_SECONDS) {
    warnings.push(
      `预计成片 ${totalSeconds.toFixed(2)} 秒，超过 ${MAX_TOTAL_SECONDS} 秒目标；请精简旁白并重新合成，不要加速或硬裁尾音。`,
    );
  }
  if (changed === 0) await progress("所有配音均可复用，本轮没有新增 TTS 调用。");

  const manifest: AudioManifest = {
    title: storyboard.title,
    model: config.ttsModel,
    voice: config.ttsVoice,
    shots,
    totalSpeechSeconds: Number(
      shots.reduce((sum, item) => sum + item.durationSeconds, 0).toFixed(6),
    ),
  };
  await writeFile(
    manifestPath,
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8",
  );

  return { manifest, manifestPath, warnings };
}
