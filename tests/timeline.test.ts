import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { validateStoryboard } from "../src/video/schema.js";
import {
  buildTimeline,
  formatSeconds,
  readAudioManifest,
} from "../src/video/timeline.js";

const exampleDir = path.join(process.cwd(), "examples", "tts-vs-duplex");
const manifestPath = path.join(exampleDir, "audio-manifest.json");
const projectDir = path.join(exampleDir, "project");

async function board() {
  return validateStoryboard(
    JSON.parse(
      await readFile(path.join(exampleDir, "storyboard.v2.json"), "utf8"),
    ),
  );
}

describe("timeline", () => {
  it("derives all shot starts and the total from measured audio", async () => {
    const manifest = await readAudioManifest(manifestPath);
    const timeline = await buildTimeline(
      await board(),
      manifest,
      manifestPath,
      projectDir,
    );
    expect(timeline.totalFrames).toBe(521);
    expect(timeline.warnings).toEqual([]);
    expect(formatSeconds(timeline.totalSeconds)).toBe("17.366667");
    expect(timeline.shots.map((shot) => shot.shot.id)).toEqual([
      "shot-01",
      "shot-02",
      "shot-03",
      "shot-04",
    ]);
    expect(timeline.shots.map((shot) => shot.durationFrames)).toEqual([
      106, 119, 191, 105,
    ]);
    expect(timeline.shots.map((shot) => shot.startFrame)).toEqual([
      0, 106, 225, 416,
    ]);
  });

  it("refuses audio whose text no longer matches the storyboard", async () => {
    const manifest = await readAudioManifest(manifestPath);
    manifest.shots[0]!.text = "这句已经改过了。";
    await expect(
      buildTimeline(await board(), manifest, manifestPath, projectDir),
    ).rejects.toThrow(/配音文本与分镜 narration 不一致/);
  });

  it("warns when the final duration leaves 15–25 seconds", async () => {
    const manifest = await readAudioManifest(manifestPath);
    manifest.shots = manifest.shots.map((shot) => ({
      ...shot,
      durationSeconds: 1.5,
    }));
    const timeline = await buildTimeline(
      await board(),
      manifest,
      manifestPath,
      projectDir,
    );
    expect(timeline.totalSeconds).toBeLessThan(15);
    expect(timeline.warnings.join(" ")).toContain("低于 15 秒目标");
  });
});
