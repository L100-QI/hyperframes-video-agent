import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { validateStoryboard } from "../src/video/schema.js";

const examplePath = path.join(
  process.cwd(),
  "examples",
  "tts-vs-duplex",
  "storyboard.v2.json",
);

async function example(): Promise<Record<string, unknown>> {
  return JSON.parse(await readFile(examplePath, "utf8")) as Record<
    string,
    unknown
  >;
}

describe("storyboard schema", () => {
  it("accepts the reference 4-shot storyboard", async () => {
    const board = validateStoryboard(await example());
    expect(board.shots.map((shot) => shot.id)).toEqual([
      "shot-01",
      "shot-02",
      "shot-03",
      "shot-04",
    ]);
    expect(board.shots.map((shot) => shot.kind)).toEqual([
      "statement",
      "flow",
      "duplex",
      "compare",
    ]);
  });

  it("rejects unknown fields so model output stays predictable", async () => {
    const board = await example();
    const shots = board.shots as Array<Record<string, unknown>>;
    shots[0] = { ...shots[0], surprise: true };
    expect(() => validateStoryboard(board)).toThrow(/surprise|Unrecognized|invalid/i);
  });

  it("rejects an emphasis that is not in the title", async () => {
    const board = await example();
    const shots = board.shots as Array<Record<string, unknown>>;
    shots[1] = { ...shots[1], emphasis: "一定不在标题里" };
    expect(() => validateStoryboard(board)).toThrow(/emphasis/);
  });

  it("requires exactly four shots with fixed ids", async () => {
    const board = await example();
    const shots = board.shots as Array<Record<string, unknown>>;
    shots[2] = { ...shots[2], id: "shot-03x" };
    expect(() => validateStoryboard(board)).toThrow(/shot-03x|Invalid|invalid/i);
  });
});
