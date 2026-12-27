import { access, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { synthesizeSpeech } from "../src/bailian/tts.js";
import { loadConfig, missingBailianConfig } from "../src/config.js";

interface NarrationShot {
  id: string;
  text: string;
}

interface NarrationFile {
  title: string;
  shots: NarrationShot[];
}

interface AudioManifestShot extends NarrationShot {
  audioFile: string;
  durationSeconds: number;
  characters: number;
  model: string;
  voice: string;
}

interface AudioManifest {
  title: string;
  model: string;
  voice: string;
  shots: AudioManifestShot[];
  totalSpeechSeconds: number;
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  const inputArg = process.argv[2];
  const outDirArg = process.argv[3];
  const manifestArg = process.argv[4];
  if (!inputArg || !outDirArg || !manifestArg) {
    console.error(
      "用法：tsx scripts/synthesize-narration.ts <narration.json> <音频目录> <manifest.json>",
    );
    process.exitCode = 2;
    return;
  }

  const config = loadConfig();
  const missing = missingBailianConfig(config);
  if (missing.length > 0) {
    console.error(`本地配置缺少：${missing.join("、")}`);
    process.exitCode = 2;
    return;
  }

  const inputPath = path.resolve(inputArg);
  const outDir = path.resolve(outDirArg);
  const manifestPath = path.resolve(manifestArg);
  const narration = JSON.parse(
    await readFile(inputPath, "utf8"),
  ) as NarrationFile;
  if (!Array.isArray(narration.shots) || narration.shots.length !== 4) {
    throw new Error("narration.json 必须正好包含 4 个镜头");
  }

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
  for (const shot of narration.shots) {
    if (!/^[a-z0-9-]+$/.test(shot.id)) {
      throw new Error(`镜头 id 只能包含小写字母、数字和连字符：${shot.id}`);
    }
    const outputPath = path.join(outDir, `${shot.id}.mp3`);
    const audioFile = path
      .relative(path.dirname(manifestPath), outputPath)
      .replaceAll("\\", "/");
    const cached = previousByShot.get(shot.id);
    if (
      cached &&
      cached.text === shot.text &&
      cached.audioFile === audioFile &&
      cached.model === config.ttsModel &&
      cached.voice === config.ttsVoice &&
      cached.durationSeconds > 0 &&
      (await exists(outputPath))
    ) {
      shots.push(cached);
      console.log(
        `${shot.id}: 复用已有配音 ${cached.durationSeconds.toFixed(3)} 秒`,
      );
      continue;
    }

    console.log(`${shot.id}: 调用百炼 TTS 合成...`);
    const result = await synthesizeSpeech({
      text: shot.text,
      outputPath,
      config,
    });
    shots.push({
      ...shot,
      audioFile,
      durationSeconds: Number(result.durationSeconds.toFixed(6)),
      characters: result.characters,
      model: result.model,
      voice: result.voice,
    });
    console.log(
      `${shot.id}: 完成，${result.durationSeconds.toFixed(3)} 秒，${result.characters} 字符`,
    );

    // Save after every shot so an interrupted run does not lose finished audio.
    const partial: AudioManifest = {
      title: narration.title,
      model: config.ttsModel,
      voice: config.ttsVoice,
      shots,
      totalSpeechSeconds: Number(
        shots
          .reduce((sum, item) => sum + item.durationSeconds, 0)
          .toFixed(6),
      ),
    };
    await writeFile(
      manifestPath,
      `${JSON.stringify(partial, null, 2)}\n`,
      "utf8",
    );
  }

  const manifest: AudioManifest = {
    title: narration.title,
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
  console.log(
    `配音清单已写入：${manifestPath}（语音合计 ${manifest.totalSpeechSeconds.toFixed(3)} 秒）`,
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`配音失败：${message}`);
  process.exitCode = 1;
});
