import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { Type } from "typebox";
import {
  defineTool,
  type ExtensionAPI,
} from "@earendil-works/pi-coding-agent";
import type { AppConfig } from "../config.js";
import {
  parseJsonFromCommand,
  runHyperframes,
} from "../hyperframes/cli.js";
import { synthesizeStoryboardNarration } from "../video/narration.js";
import { generateVideoProject } from "../video/project.js";
import { runVideoQa, formatQaSummary } from "../video/qa.js";
import { validateStoryboard, type Storyboard } from "../video/schema.js";
import {
  MAX_TOTAL_SECONDS,
  MIN_TOTAL_SECONDS,
  formatSeconds,
  type VideoTimeline,
} from "../video/timeline.js";
import type { JobStage, UiEvent } from "./types.js";

export interface AgentToolRuntime {
  jobDir: string;
  config: AppConfig;
  emit: (event: Omit<UiEvent, "id" | "at">) => Promise<void>;
  renderAttempts: { value: number };
}

interface CheckReport {
  ok?: boolean;
  lint?: { findings?: Array<Record<string, unknown>> };
  runtime?: { findings?: Array<Record<string, unknown>> };
  layout?: { findings?: Array<Record<string, unknown>> };
  motion?: { findings?: Array<Record<string, unknown>> };
  contrast?: { findings?: Array<Record<string, unknown>> };
  craft?: { findings?: Array<Record<string, unknown>> };
  audio?: { findings?: Array<Record<string, unknown>> };
}

interface Finding {
  severity: string;
  category: string;
  code: string;
  message: string;
  selector?: string;
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function clip(text: string, max = 1400): string {
  const compact = text.trim();
  return compact.length > max ? `${compact.slice(0, max)}…` : compact;
}

function estimateTimelineSeconds(
  shots: Array<{ durationSeconds: number }>,
): number {
  return (
    shots.reduce(
      (sum, shot) =>
        sum + 5 + Math.ceil(shot.durationSeconds * 30 - 1e-6) + 11,
      0,
    ) / 30
  );
}

function collectFindings(report: CheckReport): Finding[] {
  const categories = [
    "lint",
    "runtime",
    "layout",
    "motion",
    "contrast",
    "craft",
    "audio",
  ] as const;
  const findings: Finding[] = [];
  for (const category of categories) {
    const list = report[category]?.findings;
    if (!Array.isArray(list)) continue;
    for (const raw of list) {
      const severity = String(raw.severity ?? "info");
      if (severity === "info") continue;
      findings.push({
        severity,
        category,
        code: String(raw.code ?? "finding"),
        message: String(raw.message ?? ""),
        selector: typeof raw.selector === "string" ? raw.selector : undefined,
      });
    }
  }
  return findings;
}

async function runCheck(
  runtime: AgentToolRuntime,
): Promise<{ report: CheckReport; errors: Finding[]; warnings: Finding[] }> {
  const projectDir = path.join(runtime.jobDir, "project");
  if (!(await exists(path.join(projectDir, "index.html")))) {
    throw new Error("还没有 HyperFrames 工程，请先调用 build_project。");
  }
  const result = await runHyperframes(
    runtime.config,
    ["check", projectDir, "--json"],
    { cwd: projectDir, timeoutMs: 180_000 },
  );
  let report: CheckReport;
  try {
    report = parseJsonFromCommand<CheckReport>(result.stdout);
  } catch (error) {
    throw new Error(
      `HyperFrames 检查无法解析：${error instanceof Error ? error.message : String(error)}\n${clip(result.stderr || result.stdout)}`,
    );
  }
  await writeFile(
    path.join(runtime.jobDir, "check-report.json"),
    `${JSON.stringify({ exitCode: result.code, report }, null, 2)}\n`,
    "utf8",
  );
  const findings = collectFindings(report);
  return {
    report,
    errors: findings.filter((finding) => finding.severity === "error"),
    warnings: findings.filter((finding) => finding.severity === "warning"),
  };
}

function formatFindings(findings: Finding[]): string {
  return findings
    .slice(0, 12)
    .map(
      (finding) =>
        `[${finding.severity}] ${finding.category}/${finding.code}${finding.selector ? ` ${finding.selector}` : ""}: ${finding.message}`,
    )
    .join("\n");
}

async function readValidatedStoryboard(
  jobDir: string,
  fileName: "storyboard.json" | "storyboard.v1.json",
): Promise<Storyboard> {
  const filePath = path.join(jobDir, fileName);
  let raw: string;
  try {
    raw = await readFile(filePath, "utf8");
  } catch {
    throw new Error(`缺少 ${fileName}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(
      `${fileName} 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return validateStoryboard(parsed);
}

async function assertIterationEvidence(jobDir: string): Promise<Storyboard> {
  const storyboard = await readValidatedStoryboard(jobDir, "storyboard.json");
  const v1 = await readValidatedStoryboard(jobDir, "storyboard.v1.json");
  let critique = "";
  try {
    critique = (await readFile(path.join(jobDir, "storyboard_critique.md"), "utf8")).trim();
  } catch {
    critique = "";
  }
  if (JSON.stringify(v1) === JSON.stringify(storyboard)) {
    throw new Error(
      "storyboard.v1.json 与 storyboard.json 完全相同。先保存初稿，再按 storyboard_critique.md 修订定稿。",
    );
  }
  if (critique.length < 40) {
    throw new Error(
      "缺少不少于 40 字的 storyboard_critique.md。请先写具体的分镜评审意见。",
    );
  }
  return storyboard;
}

const emptyObject = Type.Object({});

export function createJobExtension(
  runtime: AgentToolRuntime,
): (pi: ExtensionAPI) => void {
  return (pi) => {
    pi.registerTool(
      defineTool({
        name: "validate_storyboard",
        label: "校验分镜",
        description:
          "校验工作目录中的分镜 JSON。默认校验 storyboard.json，也可以校验 storyboard.v1.json。报错会给出具体字段路径；通过后返回分镜摘要。",
        parameters: Type.Object({
          file: Type.Optional(
            Type.Union([
              Type.Literal("storyboard.json"),
              Type.Literal("storyboard.v1.json"),
            ]),
          ),
        }),
        promptSnippet: "validate_storyboard({file?}) 校验 storyboard.json 或 storyboard.v1.json",
        async execute(_callId, params) {
          const file = params.file ?? "storyboard.json";
          const board = await readValidatedStoryboard(runtime.jobDir, file);
          await runtime.emit({
            type: "stage",
            stage: "storyboard",
            message: `分镜校验通过：${file}，${board.shots.map((shot) => shot.kind).join(" → ")}`,
          });
          return {
            content: [
              {
                type: "text",
                text: `校验通过：${file}\n标题：${board.title}\n主张：${board.oneIdea}\n镜头：${board.shots.map((shot) => `${shot.id}(${shot.kind}, ${shot.narration.length}字)`).join(" / ")}`,
              },
            ],
            details: { file, title: board.title, kinds: board.shots.map((shot) => shot.kind) },
          };
        },
      }),
    );

    pi.registerTool(
      defineTool({
        name: "synthesize_narration",
        label: "百炼逐镜配音",
        description:
          "读取定稿 storyboard.json，逐镜调用百炼 TTS（cosyvoice-v2）。文案、模型、音色未变的镜头复用已有音频。返回每镜实测时长、预计成片时长和时长警告。若总时长不在 15–25 秒，必须修订旁白并重新调用。",
        parameters: emptyObject,
        promptSnippet: "synthesize_narration({}) 调用百炼 TTS 并读取实测时长",
        async execute() {
          const storyboard = await readValidatedStoryboard(
            runtime.jobDir,
            "storyboard.json",
          );
          await runtime.emit({
            type: "stage",
            stage: "voice",
            message: "开始逐镜调用百炼 TTS，以真实音频时长决定时间轴。",
          });
          const result = await synthesizeStoryboardNarration({
            storyboard,
            jobDir: runtime.jobDir,
            config: runtime.config,
            onProgress: async (message) => {
              await runtime.emit({ type: "info", stage: "voice", message });
            },
          });
          const total = estimateTimelineSeconds(result.manifest.shots);
          const lines = result.manifest.shots.map(
            (shot) =>
              `${shot.id}: ${shot.durationSeconds.toFixed(3)}s（${shot.characters ?? shot.text.length} 字符）`,
          );
          const summary = [
            "四镜百炼配音已完成：",
            ...lines,
            `语音合计 ${result.manifest.shots.reduce((sum, shot) => sum + shot.durationSeconds, 0).toFixed(3)}s；按 4 镜各加起势/收尾后，预计成片 ${total.toFixed(3)}s。`,
            result.warnings.length > 0
              ? `时长不在目标范围，必须修订旁白后重新合成：\n${result.warnings.join("\n")}`
              : `预计成片在 ${MIN_TOTAL_SECONDS}–${MAX_TOTAL_SECONDS} 秒目标内。`,
          ];
          await runtime.emit({
            type: "stage",
            stage: "voice",
            message: `配音完成，语音合计 ${result.manifest.shots.reduce((sum, shot) => sum + shot.durationSeconds, 0).toFixed(3)} 秒，预计成片 ${total.toFixed(2)} 秒。`,
          });
          return {
            content: [{ type: "text", text: summary.join("\n") }],
            details: {
              totalSpeechSeconds: result.manifest.shots.reduce((sum, shot) => sum + shot.durationSeconds, 0),
              estimatedTotalSeconds: total,
              shots: result.manifest.shots.map((shot) => ({
                id: shot.id,
                durationSeconds: shot.durationSeconds,
              })),
              warnings: result.warnings,
            },
          };
        },
      }),
    );

    pi.registerTool(
      defineTool({
        name: "build_project",
        label: "生成 HyperFrames 工程",
        description:
          "使用定稿 storyboard.json、audio-manifest.json 和真实配音时长，生成 4 个 HyperFrames 场景与根时间轴。要求 storyboard.v1.json 与定稿不同，且有 storyboard_critique.md。返回时间轴与警告。不要手改生成的 HTML。",
        parameters: emptyObject,
        promptSnippet: "build_project({}) 生成 HyperFrames 工程",
        async execute() {
          const storyboard = await assertIterationEvidence(runtime.jobDir);
          const manifestPath = path.join(runtime.jobDir, "audio-manifest.json");
          await runtime.emit({
            type: "stage",
            stage: "build",
            message: "按真实配音时长生成 HyperFrames 工程与 4 个场景。",
          });
          const result = await generateVideoProject({
            projectDir: path.join(runtime.jobDir, "project"),
            storyboard,
            audioManifestPath: manifestPath,
            assetsSourceDir: path.join(
              runtime.config.projectRoot,
              "templates",
              "microcourse",
              "assets",
            ),
            projectId: "bailian-video",
          });
          const report = {
            generatedAt: new Date().toISOString(),
            fps: result.timeline.fps,
            totalFrames: result.timeline.totalFrames,
            totalSeconds: result.timeline.totalSeconds,
            shots: result.timeline.shots.map((timing) => ({
              id: timing.shot.id,
              kind: timing.shot.kind,
              startSeconds: timing.startSeconds,
              durationSeconds: timing.durationSeconds,
              audioStartSeconds: timing.audioStartSeconds,
              audioDurationSeconds: timing.audioDurationSeconds,
              audioFile: timing.audioFile,
            })),
            warnings: result.warnings,
            files: result.files,
          };
          await writeFile(
            path.join(runtime.jobDir, "build-report.json"),
            `${JSON.stringify(report, null, 2)}\n`,
            "utf8",
          );
          const lines = result.timeline.shots.map(
            (timing) =>
              `${timing.shot.id} ${formatSeconds(timing.startSeconds)}s → ${formatSeconds(timing.startSeconds + timing.durationSeconds)}s（${formatSeconds(timing.durationSeconds)}s）`,
          );
          await runtime.emit({
            type: "stage",
            stage: "build",
            message: `工程已生成，总长 ${formatSeconds(result.timeline.totalSeconds)} 秒。`,
          });
          return {
            content: [
              {
                type: "text",
                text: `HyperFrames 工程已生成：project/\n总时长 ${formatSeconds(result.timeline.totalSeconds)} 秒。\n${lines.join("\n")}${result.warnings.length ? `\n时长警告：${result.warnings.join("；")}` : ""}`,
              },
            ],
            details: { totalSeconds: result.timeline.totalSeconds, warnings: result.warnings },
          };
        },
      }),
    );

    pi.registerTool(
      defineTool({
        name: "check_composition",
        label: "HyperFrames 全量检查",
        description:
          "对 project/ 运行 HyperFrames 全量检查（适配、字体、对比度、动画与运行时）。有 error 时必须修正分镜并重新构建。",
        parameters: emptyObject,
        promptSnippet: "check_composition({}) 运行 HyperFrames 检查",
        async execute() {
          await runtime.emit({
            type: "stage",
            stage: "check",
            message: "运行 HyperFrames 全量检查（lint / 布局 / 对比度 / 运行时）。",
          });
          const { errors, warnings } = await runCheck(runtime);
          if (errors.length > 0) {
            throw new Error(`HyperFrames 检查未通过：\n${formatFindings(errors)}`);
          }
          await runtime.emit({
            type: "stage",
            stage: "check",
            message: `HyperFrames 检查通过：0 个错误，${warnings.length} 个警告。`,
          });
          return {
            content: [
              {
                type: "text",
                text: warnings.length
                  ? `检查通过（0 error，${warnings.length} warning）。警告：\n${formatFindings(warnings)}`
                  : "检查通过：0 error，0 warning。可以调用 render_video。",
              },
            ],
            details: { errors: errors.length, warnings: warnings.length },
          };
        },
      }),
    );

    pi.registerTool(
      defineTool({
        name: "render_video",
        label: "渲染并机器验收",
        description:
          "实际调用 HyperFrames 渲染 output/final.mp4，随后独立执行 ffprobe、音量检测、逐镜抽帧和验收，并写入 qa-report.json。未通过验收时必须修正后重试；最多两次渲染尝试。",
        parameters: emptyObject,
        promptSnippet: "render_video({}) 渲染成片并执行最终验收",
        async execute() {
          if (!(await exists(path.join(runtime.jobDir, "build-report.json")))) {
            throw new Error("还没有构建记录，请先调用 build_project。");
          }
          const check = await runCheck(runtime);
          if (check.errors.length > 0) {
            throw new Error(
              `渲染前检查未通过，先修正再重试：\n${formatFindings(check.errors)}`,
            );
          }
          if (runtime.renderAttempts.value >= 2) {
            throw new Error("已达到本任务的渲染次数上限（2 次）。请报告具体问题，不要继续重渲染。");
          }
          runtime.renderAttempts.value += 1;
          const projectDir = path.join(runtime.jobDir, "project");
          const outputDir = path.join(runtime.jobDir, "output");
          const finalPath = path.join(outputDir, "final.mp4");
          await mkdir(outputDir, { recursive: true });
          await runtime.emit({
            type: "stage",
            stage: "render",
            message: `开始 HyperFrames 交付质量渲染（第 ${runtime.renderAttempts.value} 次）。`,
          });
          const render = await runHyperframes(
            runtime.config,
            [
              "render",
              projectDir,
              "-o",
              finalPath,
              "--quality",
              "delivery",
              "--workers",
              "2",
              "--no-wait",
            ],
            { cwd: projectDir, timeoutMs: 20 * 60 * 1000 },
          );
          if (render.code !== 0) {
            throw new Error(
              `HyperFrames 渲染失败（退出码 ${render.code}）：\n${clip(`${render.stderr}\n${render.stdout}`)}`,
            );
          }
          await runtime.emit({
            type: "stage",
            stage: "qa",
            message: "渲染完成，执行 ffprobe、音量检测、逐镜抽帧与交付验收。",
          });
          const qa = await runVideoQa(runtime.jobDir, runtime.config);
          if (!qa.passed) {
            throw new Error(
              `机器验收未通过：\n${qa.issues.map((issue) => `- ${issue}`).join("\n")}`,
            );
          }
          await runtime.emit({
            type: "stage",
            stage: "qa",
            message: `${formatQaSummary(qa)}。`,
          });
          return {
            content: [
              {
                type: "text",
                text: `成片已生成：output/final.mp4\n${formatQaSummary(qa)}\n逐镜抽帧：output/frames/01.png…04.png\n机器验收通过。最后请提醒用户播放试听确认。`,
              },
            ],
            details: { passed: qa.passed, metrics: qa.metrics },
          };
        },
      }),
    );
  };
}
