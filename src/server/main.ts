import { createReadStream } from "node:fs";
import {
  access,
  readFile,
  stat,
} from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import Fastify, { type FastifyInstance } from "fastify";
import fastifyStatic from "@fastify/static";
import { loadConfig, missingBailianConfig, type AppConfig } from "../config.js";
import {
  JobHttpError,
  JobManager,
  redactSecrets,
} from "./job-manager.js";

const ARTIFACT_FILES: Record<string, string> = {
  "storyboard.json": "storyboard.json",
  "storyboard.v1.json": "storyboard.v1.json",
  "storyboard_critique.md": "storyboard_critique.md",
  "qa-report.json": "qa-report.json",
  "audio-manifest.json": "audio-manifest.json",
  "check-report.json": "check-report.json",
  "build-report.json": "build-report.json",
};

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function contentTypeFor(name: string): string {
  if (name.endsWith(".json")) return "application/json; charset=utf-8";
  if (name.endsWith(".md")) return "text/markdown; charset=utf-8";
  return "application/octet-stream";
}

function parseRange(
  header: string,
  size: number,
): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const [, startRaw = "", endRaw = ""] = match;
  if (!startRaw && !endRaw) return null;
  let start: number;
  let end: number;
  if (!startRaw) {
    const suffix = Number(endRaw);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(startRaw);
    end = endRaw ? Number(endRaw) : size - 1;
  }
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    end < start ||
    start >= size
  ) {
    return null;
  }
  return { start, end: Math.min(end, size - 1) };
}

export interface ServerContext {
  app: FastifyInstance;
  config: AppConfig;
  jobs: JobManager;
}

export async function buildServer(
  config: AppConfig = loadConfig(),
): Promise<ServerContext> {
  const app = Fastify({ logger: false, bodyLimit: 256 * 1024 });
  const jobs = new JobManager(config);
  await jobs.init();

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof JobHttpError) {
      return reply.code(error.statusCode).send({ error: error.message });
    }
    const message = error instanceof Error ? error.message : String(error);
    const statusCode =
      typeof (error as { statusCode?: number }).statusCode === "number"
        ? (error as { statusCode: number }).statusCode
        : 500;
    if (statusCode >= 500) console.error("[api]", redactSecrets(message));
    return reply.code(statusCode).send({
      error:
        statusCode >= 500
          ? "服务器内部错误，请查看本机终端日志。"
          : redactSecrets(message),
    });
  });

  app.get("/api/health", async () => {
    const missing = missingBailianConfig(config);
    return {
      ok: missing.length === 0,
      missing,
      textModel: config.textModel,
      ttsModel: config.ttsModel,
      ttsVoice: config.ttsVoice,
      hyperframes: "0.10.78",
      pi: "1.12.0",
    };
  });

  app.get("/api/example", async () => {
    try {
      const material = await readFile(
        path.join(
          config.projectRoot,
          "examples",
          "tts-vs-duplex",
          "brief.txt",
        ),
        "utf8",
      );
      return { material, source: "examples/tts-vs-duplex/brief.txt" };
    } catch {
      return {
        material:
          "主题：TTS 和双工语音的区别\n\nTTS 把写好的文字按稿朗读成声音，是单向输出。双工模型在同一个会话里边听边回应，并能在用户插话时停下来。一个像播音员，一个像面试官。",
        source: "fallback",
      };
    }
  });

  app.get("/api/jobs", async () => ({ jobs: jobs.list() }));

  app.get("/api/jobs/latest", async () => ({
    job: jobs.latest() ?? null,
  }));

  app.get("/api/jobs/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const job = jobs.getJob(id);
    if (!job) return reply.code(404).send({ error: "任务不存在" });
    return { job };
  });

  app.post("/api/jobs", async (request, reply) => {
    const body = (request.body ?? {}) as { material?: unknown };
    if (typeof body.material !== "string") {
      return reply.code(400).send({ error: "请求体需要包含文本字段 material" });
    }
    const job = await jobs.createJob(body.material);
    return reply.code(201).send({ job });
  });

  app.get("/api/jobs/:id/file/:name", async (request, reply) => {
    const { id, name } = request.params as { id: string; name: string };
    if (!jobs.getJob(id)) return reply.code(404).send({ error: "任务不存在" });
    const relative = ARTIFACT_FILES[name];
    if (!relative) return reply.code(404).send({ error: "文件不允许访问" });
    const filePath = jobs.pathFor(id, relative);
    if (!(await exists(filePath))) return reply.code(404).send({ error: "文件尚未生成" });
    return reply
      .type(contentTypeFor(name))
      .send(await readFile(filePath));
  });

  app.get("/api/jobs/:id/frames/:index", async (request, reply) => {
    const { id, index } = request.params as { id: string; index: string };
    if (!jobs.getJob(id)) return reply.code(404).send({ error: "任务不存在" });
    if (!/^[1-4]$/.test(index)) return reply.code(404).send({ error: "抽帧不存在" });
    const filePath = jobs.pathFor(
      id,
      path.join("output", "frames", `${index.padStart(2, "0")}.png`),
    );
    if (!(await exists(filePath))) return reply.code(404).send({ error: "抽帧尚未生成" });
    return reply.type("image/png").send(createReadStream(filePath));
  });

  app.get("/api/jobs/:id/video", async (request, reply) => {
    const { id } = request.params as { id: string };
    if (!jobs.getJob(id)) return reply.code(404).send({ error: "任务不存在" });
    const filePath = jobs.pathFor(id, path.join("output", "final.mp4"));
    if (!(await exists(filePath))) return reply.code(404).send({ error: "成片尚未生成" });
    const info = await stat(filePath);
    const rangeHeader = request.headers.range;
    reply.header("Accept-Ranges", "bytes").header("Content-Type", "video/mp4");
    if (!rangeHeader) {
      reply.header("Content-Length", info.size);
      return reply.send(createReadStream(filePath));
    }
    const range = parseRange(rangeHeader, info.size);
    if (!range) {
      return reply
        .code(416)
        .header("Content-Range", `bytes */${info.size}`)
        .send();
    }
    reply
      .code(206)
      .header("Content-Range", `bytes ${range.start}-${range.end}/${info.size}`)
      .header("Content-Length", range.end - range.start + 1);
    return reply.send(
      createReadStream(filePath, { start: range.start, end: range.end }),
    );
  });

  const webDir = path.join(config.projectRoot, "dist", "web");
  if (await exists(path.join(webDir, "index.html"))) {
    await app.register(fastifyStatic, {
      root: webDir,
      prefix: "/",
      wildcard: false,
    });
  } else {
    app.get("/", async (_request, reply) =>
      reply
        .type("text/plain; charset=utf-8")
        .send("前端尚未构建。请运行 npm run build 后再启动应用。"),
    );
  }

  return { app, config, jobs };
}

async function main(): Promise<void> {
  const config = loadConfig();
  const { app } = await buildServer(config);
  await app.listen({ host: "127.0.0.1", port: config.port });
  console.log(`声画间已启动：http://127.0.0.1:${config.port}`);
  console.log(`文本模型：${config.textModel}；配音：${config.ttsModel} / ${config.ttsVoice}`);
  const missing = missingBailianConfig(config);
  if (missing.length > 0) {
    console.warn(`缺少本地配置：${missing.join("、")}，任务提交前需要在 .env 中补齐。`);
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
