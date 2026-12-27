import { readFile } from "node:fs/promises";
import path from "node:path";
import { loadConfig } from "../src/config.js";
import { generateVideoProject } from "../src/video/project.js";
import { formatSeconds } from "../src/video/timeline.js";

function option(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  if (index === -1) return undefined;
  return process.argv[index + 1];
}

async function main(): Promise<void> {
  const storyboardPath = option("--storyboard");
  const manifestPath = option("--audio-manifest");
  const projectDir = option("--project-dir");
  if (!storyboardPath || !manifestPath || !projectDir) {
    console.error(
      "用法：tsx scripts/build-video.ts --storyboard <json> --audio-manifest <json> --project-dir <dir> [--project-id <id>]",
    );
    process.exitCode = 2;
    return;
  }

  const config = loadConfig();
  const storyboard = JSON.parse(
    await readFile(path.resolve(storyboardPath), "utf8"),
  ) as unknown;
  const result = await generateVideoProject({
    projectDir: path.resolve(projectDir),
    storyboard,
    audioManifestPath: path.resolve(manifestPath),
    assetsSourceDir: path.join(config.projectRoot, "templates", "microcourse", "assets"),
    projectId: option("--project-id"),
  });

  console.log(`已生成 HyperFrames 项目：${result.projectDir}`);
  console.log(`总时长：${formatSeconds(result.timeline.totalSeconds)} 秒`);
  for (const timing of result.timeline.shots) {
    console.log(
      `${timing.shot.id} [${timing.shot.kind}] 起 ${formatSeconds(timing.startSeconds)}s，时长 ${formatSeconds(timing.durationSeconds)}s，配音起 ${formatSeconds(timing.audioStartSeconds)}s，配音 ${formatSeconds(timing.audioDurationSeconds)}s`,
    );
  }
  if (result.warnings.length > 0) {
    console.log("时长提醒：");
    for (const warning of result.warnings) console.log(`- ${warning}`);
  } else {
    console.log("时长范围：15–25 秒，符合课堂成片要求。");
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`生成失败：${message}`);
  process.exitCode = 1;
});
