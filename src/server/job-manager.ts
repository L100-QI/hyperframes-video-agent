import { randomBytes } from "node:crypto";
import {
  access,
  mkdir,
  readFile,
  readdir,
  rename,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import {
  createAgentSession,
  DefaultResourceLoader,
  SessionManager,
  SettingsManager,
  type AgentSession,
} from "@earendil-works/pi-coding-agent";
import type { AppConfig } from "../config.js";
import { missingBailianConfig } from "../config.js";
import { createBailianRuntime } from "../pi/runtime.js";
import { createJobExtension, type AgentToolRuntime } from "../agent/tools.js";
import type {
  JobArtifacts,
  JobSnapshot,
  JobStage,
  QaSummary,
  UiEvent,
} from "../agent/types.js";
import { runVideoQa } from "../video/qa.js";
import { validateStoryboard } from "../video/schema.js";
import { formatSeconds } from "../video/timeline.js";

const TOOL_STAGES: Record<string, JobStage> = {
  validate_storyboard: "storyboard",
  synthesize_narration: "voice",
  build_project: "build",
  check_composition: "check",
  render_video: "render",
};

const TOOL_LABELS: Record<string, string> = {
  validate_storyboard: "校验分镜",
  synthesize_narration: "调用百炼 TTS 配音",
  build_project: "生成 HyperFrames 工程",
  check_composition: "运行 HyperFrames 全量检查",
  render_video: "渲染成片并做机器验收",
};

export function redactSecrets(value: string): string {
  return value
    .replace(/sk-[A-Za-z0-9._-]{8,}/g, "sk-***")
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "Bearer ***");
}

function errorText(error: unknown): string {
  return redactSecrets(error instanceof Error ? error.message : String(error));
}

function deriveTitle(material: string): string {
  const lines = material
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^#{1,6}\s*/, "")
        .replace(/[*_`>]/g, "")
        .replace(/^(主题|题目|标题|任务)[：:]\s*/, "")
        .trim(),
    )
    .filter((line) => line.length > 0);
  const candidate = lines.find((line) => !/^(演示素材|素材|作业|任务)$/.test(line)) ?? lines[0];
  const title = candidate ?? "一条新微课";
  return [...title].length > 28 ? `${[...title].slice(0, 28).join("")}…` : title;
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function toQaSummary(report: Awaited<ReturnType<typeof runVideoQa>>): QaSummary {
  return {
    passed: report.passed,
    checkedAt: report.checkedAt,
    issues: report.issues,
    warnings: report.warnings,
    metrics: report.metrics,
    checks: report.checks,
    shots: report.shots,
  };
}

function buildArtifacts(jobId: string, report?: Awaited<ReturnType<typeof runVideoQa>>): JobArtifacts {
  return {
    videoUrl: `/api/jobs/${jobId}/video`,
    qaUrl: `/api/jobs/${jobId}/file/qa-report.json`,
    storyboardUrl: `/api/jobs/${jobId}/file/storyboard.json`,
    storyboardV1Url: `/api/jobs/${jobId}/file/storyboard.v1.json`,
    critiqueUrl: `/api/jobs/${jobId}/file/storyboard_critique.md`,
    audioManifestUrl: `/api/jobs/${jobId}/file/audio-manifest.json`,
    frames: report?.shots
      .map((shot, index) => ({
        index: index + 1,
        shotId: shot.id,
        url: `/api/jobs/${jobId}/frames/${index + 1}`,
      }))
      .filter((_, index) => Boolean(report?.shots[index]?.frame)),
  };
}

const JOB_PROMPT = (title: string) => `请为当前任务工作目录中的 input.md 制作一条可交付的 4 镜中文微课。

先阅读 input.md，再严格遵循 bailian-short-video skill。请按以下顺序实际执行并产出文件：
1. 写 storyboard.v1.json（初稿），用 validate_storyboard 校验。
2. 写 storyboard_critique.md，做具体自检；将修订后的定稿写入 storyboard.json，并校验通过。v1 与定稿必须不同。
3. 调用 synthesize_narration 获取真实配音时长。若预计成片不在 15–25 秒，按 skill 的规则修订旁白并重新校验、重新合成，直到时长合规。
4. 调用 build_project、check_composition；遇到错误就修正并重新构建。
5. 调用 render_video 完成真实渲染与机器验收。未通过时按问题修正，最多重试到工具上限；只有“机器验收通过”才能结束。

不要只给方案。不要使用 shell。不要编造事实。不要向用户提问。当前素材标题参考：${title}。`;

const REPAIR_PROMPT = (issues: string[]) => `应用侧独立验收未通过。请在不改变任务目标的前提下修复下面列出的问题，然后重新验证和渲染（不要重复调用结果未受影响的付费步骤）：
${issues.map((issue) => `- ${issue}`).join("\n")}
仍然必须遵守 bailian-short-video skill。修完后调用必要的工具，直到 render_video 的机器验收通过；若重试次数已达上限，请如实报告阻塞原因。`;

export class JobHttpError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
  ) {
    super(message);
  }
}

export class JobManager {
  readonly jobs = new Map<string, JobSnapshot>();
  private readonly writeChains = new Map<string, Promise<void>>();
  private activeJobId: string | null = null;
  private readonly runsDir: string;

  constructor(private readonly config: AppConfig) {
    this.runsDir = path.join(config.projectRoot, "runs");
  }

  async init(): Promise<void> {
    await mkdir(this.runsDir, { recursive: true });
    const entries = await readdir(this.runsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const jobFile = path.join(this.runsDir, entry.name, "job.json");
      if (!(await exists(jobFile))) continue;
      try {
        const job = JSON.parse(await readFile(jobFile, "utf8")) as JobSnapshot;
        if (job.status === "running" || job.status === "queued") {
          job.status = "failed";
          job.stage = "failed";
          job.error = "应用服务在任务完成前退出，请重新生成。";
          job.events.push({
            id: (job.events.at(-1)?.id ?? 0) + 1,
            at: new Date().toISOString(),
            type: "error",
            stage: "failed",
            message: job.error,
          });
          await this.writeJob(job);
        }
        this.jobs.set(job.id, job);
      } catch (error) {
        console.warn(`[jobs] 跳过无法读取的任务 ${entry.name}: ${errorText(error)}`);
      }
    }
  }

  private jobDir(id: string): string {
    return path.join(this.runsDir, id);
  }

  private async writeJob(job: JobSnapshot): Promise<void> {
    const dir = this.jobDir(job.id);
    const target = path.join(dir, "job.json");
    const temporary = path.join(dir, "job.json.tmp");
    await writeFile(temporary, `${JSON.stringify(job, null, 2)}\n`, "utf8");
    await rename(temporary, target);
  }

  async createJob(materialInput: string): Promise<JobSnapshot> {
    const material = materialInput.trim();
    if (material.length < 40) {
      throw new JobHttpError("素材太短，请至少提供 40 个字符的主题或要点。", 400);
    }
    if (material.length > 20_000) {
      throw new JobHttpError("素材超过 20,000 字符，请先压缩到本次微课所需的范围。", 400);
    }
    const missing = missingBailianConfig(this.config);
    if (missing.length > 0) {
      throw new JobHttpError(
        `缺少本地百炼配置：${missing.join("、")}。请填写 .env 后重启应用。`,
        503,
      );
    }
    if (this.activeJobId) {
      throw new JobHttpError("已有一条视频正在生成，请等待它完成。", 409);
    }

    const now = new Date().toISOString();
    const id = `job-${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;
    const title = deriveTitle(material);
    const job: JobSnapshot = {
      id,
      status: "queued",
      stage: "queued",
      createdAt: now,
      updatedAt: now,
      title,
      materialPreview: material.replace(/\s+/g, " ").slice(0, 180),
      events: [],
      artifacts: {},
    };
    const dir = this.jobDir(id);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, "input.md"), `${material}\n`, "utf8");
    this.jobs.set(id, job);
    this.activeJobId = id;
    await this.emit(job, {
      type: "stage",
      stage: "queued",
      message: "任务已创建，正在启动嵌入的 Pi 会话。",
    });
    void this.runJob(id).catch((error) => {
      console.error(`[jobs] ${id} 未捕获错误:`, errorText(error));
    });
    return job;
  }

  private async emit(job: JobSnapshot, input: Omit<UiEvent, "id" | "at">): Promise<void> {
    const event: UiEvent = {
      id: (job.events.at(-1)?.id ?? 0) + 1,
      at: new Date().toISOString(),
      ...input,
    };
    job.events.push(event);
    if (job.events.length > 300) job.events.splice(0, job.events.length - 300);
    job.updatedAt = event.at;
    if (input.stage && job.status === "running") job.stage = input.stage;
    const previous = this.writeChains.get(job.id) ?? Promise.resolve();
    const next = previous
      .then(() => this.writeJob(job))
      .catch((error) => {
        console.error(`[jobs] 写入 ${job.id} 失败:`, errorText(error));
      });
    this.writeChains.set(job.id, next);
    await next;
  }

  private async runPrompt(
    session: AgentSession,
    text: string,
    timeoutMs: number,
  ): Promise<{ timedOut: boolean }> {
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      void session.abort();
    }, timeoutMs);
    try {
      await session.prompt(text);
    } finally {
      clearTimeout(timer);
    }
    return { timedOut };
  }

  private async runJob(id: string): Promise<void> {
    const job = this.jobs.get(id);
    if (!job) return;
    const jobDir = this.jobDir(id);
    let session: AgentSession | undefined;
    let unsubscribe: (() => void) | undefined;
    try {
      job.status = "running";
      await this.emit(job, {
        type: "stage",
        stage: "storyboard",
        message: "Pi 会话启动：加载工作流 skill 与百炼文本模型。",
      });

      const { runtime, model } = await createBailianRuntime(
        this.config,
        path.join(jobDir, ".pi", "runtime"),
      );
      const settingsManager = SettingsManager.inMemory(
        { retry: { enabled: true, maxRetries: 1 } },
        { projectTrusted: true },
      );
      const agentDir = path.join(jobDir, ".pi", "agent");
      const toolRuntime: AgentToolRuntime = {
        jobDir,
        config: this.config,
        emit: async (event) => this.emit(job, event),
        renderAttempts: { value: 0 },
      };
      const resourceLoader = new DefaultResourceLoader({
        cwd: jobDir,
        agentDir,
        settingsManager,
        additionalSkillPaths: [
          path.join(
            this.config.projectRoot,
            ".agents",
            "skills",
            "bailian-short-video",
          ),
          path.join(
            this.config.projectRoot,
            ".agents",
            "skills",
            "hyperframes",
          ),
        ],
        extensionFactories: [createJobExtension(toolRuntime)],
        skillsOverride: (current) => ({
          skills: current.skills.filter((skill) =>
            ["bailian-short-video", "hyperframes"].includes(skill.name),
          ),
          diagnostics: current.diagnostics,
        }),
        appendSystemPrompt: [
          "你正在“声画间”应用的受限微课任务会话中工作。只用提供的工具；不要尝试 shell，不读取工作目录之外的文件。严格遵循 bailian-short-video skill。",
        ],
        noContextFiles: true,
      });
      await resourceLoader.reload();
      const loadedSkills = resourceLoader.getSkills();
      const skillNames = loadedSkills.skills.map((skill) => skill.name);
      if (!skillNames.includes("bailian-short-video")) {
        throw new Error(
          `未能加载 bailian-short-video skill。诊断：${loadedSkills.diagnostics.map((item) => item.message).join("; ")}`,
        );
      }
      const created = await createAgentSession({
        cwd: jobDir,
        agentDir,
        model,
        thinkingLevel: "off",
        modelRuntime: runtime,
        resourceLoader,
        tools: [
          "read",
          "write",
          "edit",
          "ls",
          "validate_storyboard",
          "synthesize_narration",
          "build_project",
          "check_composition",
          "render_video",
        ],
        sessionManager: SessionManager.inMemory(jobDir),
        settingsManager,
      });
      session = created.session;
      unsubscribe = session.subscribe((event) => {
        if (event.type === "tool_execution_start") {
          const stage = TOOL_STAGES[event.toolName] ?? job.stage;
          void this.emit(job, {
            type: "tool_start",
            stage,
            tool: event.toolName,
            message: `调用工具：${TOOL_LABELS[event.toolName] ?? event.toolName}`,
          });
        } else if (event.type === "tool_execution_end") {
          const stage = TOOL_STAGES[event.toolName] ?? job.stage;
          void this.emit(job, {
            type: "tool_end",
            stage,
            tool: event.toolName,
            message: event.isError
              ? `工具 ${event.toolName} 返回失败，将由智能体修正`
              : `工具 ${event.toolName} 执行完成`,
          });
        }
      });

      await this.emit(job, {
        type: "info",
        stage: "storyboard",
        message: `已加载技能：${skillNames.join("、")}；可用工具：${session.getActiveToolNames().join("、")}`,
      });

      const first = await this.runPrompt(
        session,
        `/skill:bailian-short-video ${JOB_PROMPT(job.title)}`,
        25 * 60 * 1000,
      );
      let finalMessage = session.getLastAssistantText() ?? "";

      let qa = await runVideoQa(jobDir, this.config);
      if (!qa.passed && !first.timedOut) {
        await this.emit(job, {
          type: "stage",
          stage: "qa",
          message: "应用侧独立验收未通过，向同一 Pi 会话发起一次修正。",
        });
        await this.runPrompt(
          session,
          REPAIR_PROMPT(qa.issues),
          15 * 60 * 1000,
        );
        finalMessage = session.getLastAssistantText() ?? finalMessage;
        qa = await runVideoQa(jobDir, this.config);
      }

      // Update the display title from the validated storyboard when available.
      try {
        const storyboard = validateStoryboard(
          JSON.parse(await readFile(path.join(jobDir, "storyboard.json"), "utf8")),
        );
        job.title = storyboard.title;
      } catch {
        // The QA report already explains a missing or invalid storyboard.
      }

      job.qa = toQaSummary(qa);
      job.artifacts = buildArtifacts(job.id, qa);
      job.finalMessage = redactSecrets(finalMessage.trim()).slice(0, 5000);
      if (qa.passed) {
        job.status = "completed";
        job.stage = "completed";
        job.error = undefined;
        await this.emit(job, {
          type: "stage",
          stage: "completed",
          message: `任务完成：成片 ${formatSeconds(qa.metrics.durationSeconds ?? 0)} 秒，机器验收通过，等待用户试听确认。`,
        });
      } else {
        job.status = "failed";
        job.stage = "failed";
        job.error = `机器验收未通过：${qa.issues.join("；")}`;
        await this.emit(job, {
          type: "error",
          stage: "failed",
          message: job.error,
        });
      }
      if (job.finalMessage) {
        await this.emit(job, {
          type: "assistant",
          stage: job.status === "completed" ? "completed" : "failed",
          message: job.finalMessage,
        });
      }
    } catch (error) {
      job.status = "failed";
      job.stage = "failed";
      job.error = errorText(error);
      job.artifacts = buildArtifacts(job.id, job.qa);
      await this.emit(job, {
        type: "error",
        stage: "failed",
        message: redactSecrets(job.error),
      });
    } finally {
      unsubscribe?.();
      session?.dispose();
      this.activeJobId = null;
    }
  }

  getJob(id: string): JobSnapshot | undefined {
    return this.jobs.get(id);
  }

  latest(): JobSnapshot | undefined {
    return [...this.jobs.values()].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    )[0];
  }

  list(): Array<Pick<JobSnapshot, "id" | "status" | "stage" | "title" | "createdAt" | "updatedAt">> {
    return [...this.jobs.values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 12)
      .map((job) => ({
        id: job.id,
        status: job.status,
        stage: job.stage,
        title: job.title,
        createdAt: job.createdAt,
        updatedAt: job.updatedAt,
      }));
  }

  pathFor(id: string, relative: string): string {
    return path.join(this.jobDir(id), relative);
  }

  isActive(id: string): boolean {
    return this.activeJobId === id;
  }
}
