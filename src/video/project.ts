import { cp, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  type Storyboard,
  validateStoryboard,
} from "./schema.js";
import {
  type VideoTimeline,
  buildTimeline,
  formatSeconds,
  readAudioManifest,
} from "./timeline.js";
import { escapeHtml } from "./shared.js";
import { renderStatementScene } from "./scenes/statement.js";
import { renderFlowScene } from "./scenes/flow.js";
import { renderDuplexScene } from "./scenes/duplex.js";
import { renderCompareScene } from "./scenes/compare.js";

export interface GenerateVideoOptions {
  projectDir: string;
  storyboard: unknown;
  audioManifestPath: string;
  assetsSourceDir: string;
  projectId?: string;
}

export interface GenerateVideoResult {
  storyboard: Storyboard;
  timeline: VideoTimeline;
  projectDir: string;
  files: string[];
  warnings: string[];
}

function safeProjectId(projectId: string | undefined, title: string): string {
  const raw = (projectId ?? title).trim().toLowerCase();
  const cleaned = raw
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "bailian-video";
}

function renderRootHtml(storyboard: Storyboard, timeline: VideoTimeline): string {
  const scenes = timeline.shots
    .map((timing, index) => {
      const file = `${String(index + 1).padStart(2, "0")}-${timing.shot.kind}.html`;
      return `    <div
      id="${timing.shot.id}"
      class="clip"
      data-composition-id="${timing.shot.id}"
      data-composition-src="compositions/${file}"
      data-start="${formatSeconds(timing.startSeconds)}"
      data-duration="${formatSeconds(timing.durationSeconds)}"
      data-track-index="1"
      data-track-kind="graphics"
      data-width="1920"
      data-height="1080"
    ></div>`;
    })
    .join("\n");

  const audio = timeline.shots
    .map(
      (timing) => `    <audio
      id="voice-${timing.shot.id}"
      class="clip"
      src="${escapeHtml(timing.audioFile)}"
      data-start="${formatSeconds(timing.audioStartSeconds)}"
      data-duration="${formatSeconds(timing.audioDurationSeconds)}"
      data-track-index="3"
      data-volume="1"
    ></audio>`,
    )
    .join("\n");

  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <title>${escapeHtml(storyboard.title)}</title>
    <link rel="stylesheet" href="assets/fonts/noto-sans-sc.css" />
    <script src="assets/vendor/gsap.min.js"></script>
    <style>
      html, body {
        margin: 0;
        width: 1920px;
        height: 1080px;
        overflow: hidden;
        background: #0B1226;
      }
    </style>
  </head>
  <body>
    <div
      id="root"
      data-composition-id="main"
      data-start="0"
      data-duration="${formatSeconds(timeline.totalSeconds)}"
      data-width="1920"
      data-height="1080"
      data-fps="${timeline.fps}"
    >
${scenes}

${audio}
    </div>
    <script>
      (() => {
        const tl = gsap.timeline({ paused: true });
        window.__timelines = window.__timelines || {};
        window.__timelines["main"] = tl;
        tl.seek(0);
      })();
    </script>
  </body>
</html>
`;
}

function renderScene(
  storyboard: Storyboard,
  timing: VideoTimeline["shots"][number],
  index: number,
): string {
  switch (timing.shot.kind) {
    case "statement":
      return renderStatementScene(storyboard, timing, index);
    case "flow":
      return renderFlowScene(storyboard, timing, index);
    case "duplex":
      return renderDuplexScene(storyboard, timing, index);
    case "compare":
      return renderCompareScene(storyboard, timing, index);
  }
}

/**
 * Generate a complete HyperFrames project from a validated storyboard and
 * real TTS audio. Every shot's slot and timeline derive from measured audio.
 */
export async function generateVideoProject(
  options: GenerateVideoOptions,
): Promise<GenerateVideoResult> {
  const storyboard = validateStoryboard(options.storyboard);
  const projectDir = path.resolve(options.projectDir);
  const audioManifest = await readAudioManifest(options.audioManifestPath);
  const timeline = await buildTimeline(
    storyboard,
    audioManifest,
    path.resolve(options.audioManifestPath),
    projectDir,
  );
  const projectId = safeProjectId(options.projectId, storyboard.title);

  await mkdir(path.join(projectDir, "compositions"), { recursive: true });
  await mkdir(path.join(projectDir, "assets"), { recursive: true });
  await cp(
    path.join(options.assetsSourceDir, "fonts"),
    path.join(projectDir, "assets", "fonts"),
    { recursive: true, force: true },
  );
  await cp(
    path.join(options.assetsSourceDir, "vendor"),
    path.join(projectDir, "assets", "vendor"),
    { recursive: true, force: true },
  );

  const files: string[] = [];
  for (const [index, timing] of timeline.shots.entries()) {
    const fileName = `${String(index + 1).padStart(2, "0")}-${timing.shot.kind}.html`;
    const scenePath = path.join(projectDir, "compositions", fileName);
    await writeFile(scenePath, renderScene(storyboard, timing, index), "utf8");
    files.push(path.relative(projectDir, scenePath).replaceAll("\\", "/"));
  }

  const rootPath = path.join(projectDir, "index.html");
  await writeFile(rootPath, renderRootHtml(storyboard, timeline), "utf8");
  files.unshift("index.html");

  const schema = {
    $schema: "https://hyperframes.heygen.com/schema/hyperframes.json",
    registry: "https://raw.githubusercontent.com/heygen-com/hyperframes/main/registry",
    paths: {
      blocks: "compositions",
      components: "compositions/components",
      assets: "assets",
    },
    media: { autoProxy: true },
    authoringSkill: "hyperframes",
  };
  const meta = {
    id: projectId,
    name: storyboard.title,
    generatedBy: "bailian-video-agent",
  };
  await writeFile(
    path.join(projectDir, "hyperframes.json"),
    `${JSON.stringify(schema, null, 2)}\n`,
    "utf8",
  );
  await writeFile(
    path.join(projectDir, "meta.json"),
    `${JSON.stringify(meta, null, 2)}\n`,
    "utf8",
  );
  files.push("hyperframes.json", "meta.json");

  return {
    storyboard,
    timeline,
    projectDir,
    files,
    warnings: timeline.warnings,
  };
}
