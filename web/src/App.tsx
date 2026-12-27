import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { api } from "./api";
import type {
  HealthInfo,
  JobSnapshot,
  JobStage,
  JobStatus,
  QaCheck,
  UiEvent,
} from "./types";

const STAGE_LABELS: Record<JobStage, string> = {
  queued: "等待启动",
  storyboard: "脚本与分镜",
  voice: "百炼配音",
  build: "构建工程",
  check: "HyperFrames 检查",
  render: "渲染成片",
  qa: "机器验收",
  completed: "已完成",
  failed: "未通过",
};

const STATUS_LABELS: Record<JobStatus, string> = {
  queued: "排队中",
  running: "制作中",
  completed: "已交付",
  failed: "需处理",
};

const STAGE_ORDER: Record<JobStage, number> = {
  queued: -1,
  storyboard: 0,
  voice: 1,
  build: 2,
  check: 2,
  render: 2,
  qa: 3,
  completed: 4,
  failed: -1,
};

const STEPS = [
  {
    title: "写分镜",
    note: "v1 → 自检 → 定稿",
    en: "DIRECTION",
  },
  {
    title: "百炼配音",
    note: "逐镜实测音频时长",
    en: "VOICE",
  },
  {
    title: "HyperFrames",
    note: "1920×1080 · 30fps",
    en: "RENDER",
  },
  {
    title: "机器验收",
    note: "ffprobe / 音量 / 抽帧",
    en: "ACCEPTANCE",
  },
];

const CHECK_LABELS: Record<string, string> = {
  storyboard: "分镜定稿结构",
  iteration_evidence: "分镜迭代证据",
  audio_manifest: "百炼配音文件",
  duration_target: "15–25 秒目标",
  video_output: "最终成片文件",
  resolution: "16:9 高清画幅",
  video_codec: "H.264 视频编码",
  fps: "30fps 帧率",
  audio_stream: "成片音轨",
  video_duration: "成片与时间轴一致",
  final_in_range: "成片时长在范围内",
  audio_signal: "音轨非静音",
  shot_frames: "四镜逐镜抽帧",
  media: "成片可被探测",
};

function formatClock(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleTimeString("zh-CN", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatNumber(value: number | undefined, digits = 2): string {
  return typeof value === "number" && Number.isFinite(value)
    ? value.toFixed(digits)
    : "—";
}

function formatBytes(value: number | undefined): string {
  if (!value) return "—";
  return value >= 1024 * 1024
    ? `${(value / 1024 / 1024).toFixed(1)} MB`
    : `${Math.round(value / 1024)} KB`;
}

function previewText(text: string, max = 220): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function stageIndex(job: JobSnapshot): number {
  if (job.status === "completed") return STEPS.length;
  if (job.stage !== "failed") return STAGE_ORDER[job.stage];
  const previous = [...job.events]
    .reverse()
    .find((event) => event.stage !== "failed" && event.stage !== "completed");
  return previous ? STAGE_ORDER[previous.stage] : -1;
}

function stepState(job: JobSnapshot | null, index: number): string {
  if (!job) return "waiting";
  if (job.status === "completed") return "done";
  const at = stageIndex(job);
  if (job.status === "failed") {
    if (index < at) return "done";
    if (index === Math.max(0, at)) return "failed";
    return "waiting";
  }
  if (index < at) return "done";
  if (index === at) return "active";
  return "waiting";
}

function eventTone(event: UiEvent): string {
  if (event.type === "error") return "error";
  if (event.type === "assistant") return "assistant";
  if (event.type === "tool_start") return "tool";
  if (event.type === "tool_end") return "done";
  if (event.type === "stage") return "stage";
  return "info";
}

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}

function HeroArt() {
  return (
    <div className="hero-art" aria-hidden="true">
      <div className="art-board">
        <div className="art-top">
          <span>声音工坊</span>
          <b>4 SHOTS</b>
        </div>
        <div className="art-shots">
          <div className="art-shot shot-one">
            <span>01</span>
            <strong>念稿</strong>
            <i />
          </div>
          <div className="art-shot shot-two">
            <span>02</span>
            <strong>
              只去
              <br />
              不回
            </strong>
            <i />
          </div>
          <div className="art-shot shot-three">
            <span>03</span>
            <strong>
              会回应
            </strong>
            <i />
          </div>
          <div className="art-shot shot-four">
            <span>04</span>
            <strong>≠</strong>
            <i />
          </div>
        </div>
        <div className="art-bottom">
          <span>实测配音定轴</span>
          <span>1920×1080 / 30FPS</span>
        </div>
      </div>
      <div className="art-tag tag-a">分镜 v1 → v2</div>
      <div className="art-tag tag-b">验收通过 ✓</div>
      <div className="art-ring" />
    </div>
  );
}

function Steps({ job }: { job: JobSnapshot | null }) {
  return (
    <div className="steps" aria-label="制作步骤">
      {STEPS.map((step, index) => {
        const state = stepState(job, index);
        return (
          <div className={`step step-${state}`} key={step.title}>
            <div className="step-marker">
              <span>{String(index + 1).padStart(2, "0")}</span>
              <i />
            </div>
            <div className="step-copy">
              <div className="step-title">
                <strong>{step.title}</strong>
                <em>{step.en}</em>
              </div>
              <span>{step.note}</span>
            </div>
            <div className="step-state" aria-hidden="true">
              {state === "done" ? "✓" : state === "failed" ? "!" : ""}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function EventLog({ job }: { job: JobSnapshot }) {
  const logRef = useRef<HTMLDivElement>(null);
  const events = job.events.slice(-80);
  useEffect(() => {
    const element = logRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [job.events.length]);
  return (
    <div className="log" ref={logRef} aria-label="智能体运行记录">
      {events.length === 0 ? (
        <div className="log-empty">正在唤醒会话…</div>
      ) : (
        events.map((event) => (
          <div className={`log-row tone-${eventTone(event)}`} key={event.id}>
            <span className="log-time">{formatClock(event.at)}</span>
            <i className="log-dot" />
            <span className="log-message">{previewText(event.message)}</span>
          </div>
        ))
      )}
    </div>
  );
}

function QaCheckRow({ check }: { check: QaCheck }) {
  return (
    <li className={check.passed ? "qa-check ok" : "qa-check bad"}>
      <span className="qa-check-icon">{check.passed ? "✓" : "×"}</span>
      <div>
        <strong>{CHECK_LABELS[check.name] ?? check.name}</strong>
        <p>{check.detail}</p>
      </div>
    </li>
  );
}

function Artifacts({ job }: { job: JobSnapshot }) {
  const files = [
    { href: job.artifacts.videoUrl, label: "下载 MP4", fileName: "final.mp4", primary: true },
    { href: job.artifacts.storyboardUrl, label: "分镜定稿", fileName: "storyboard.json" },
    { href: job.artifacts.storyboardV1Url, label: "分镜初稿", fileName: "storyboard.v1.json" },
    { href: job.artifacts.critiqueUrl, label: "评审记录", fileName: "storyboard_critique.md" },
    { href: job.artifacts.qaUrl, label: "验收报告", fileName: "qa-report.json" },
  ].filter((file) => Boolean(file.href));
  return (
    <div className="artifact-links">
      {files.map((file) => (
        <a
          className={file.primary ? "artifact-link primary" : "artifact-link"}
          download={file.fileName}
          href={file.href}
          key={file.label}
        >
          {file.primary ? "↓" : "↗"} {file.label}
        </a>
      ))}
    </div>
  );
}

function ResultSection({ job }: { job: JobSnapshot }) {
  const qa = job.qa;
  const metrics = qa?.metrics;
  const title = job.title;
  const frames = job.artifacts.frames ?? [];
  const canPlay =
    job.status === "completed" || Boolean(qa?.metrics.durationSeconds);
  const videoUrl = job.artifacts.videoUrl;
  return (
    <section className="result-section" id="result" aria-live="polite">
      <div className="section-heading">
        <div className="heading-index">03</div>
        <div>
          <h2>成片与验收</h2>
          <p>{job.status === "completed" ? "真实配音、真实渲染、真实检查。" : "这次没有通过，下面保留了可检查的记录。"}</p>
        </div>
        <div className="result-heading-meta">
          <span className="result-title">{title}</span>
          <span>{formatDate(job.updatedAt)}</span>
        </div>
      </div>

      <div className="result-grid">
        <div className="video-card">
          <div className="video-card-top">
            <span>FINAL CUT</span>
            <span>
              {job.status === "completed" ? "机器验收通过" : "请查看验收问题"}
            </span>
          </div>
          {canPlay && videoUrl ? (
            <video
              controls
              playsInline
              preload="metadata"
              poster={frames[0]?.url}
              src={videoUrl}
            >
              你的浏览器不支持 HTML5 视频。
            </video>
          ) : (
            <div className="video-missing">
              <span>MP4 尚未生成</span>
              <p>上一次运行在成片生成前停止，具体原因见右侧验收记录。</p>
            </div>
          )}
          <div className="video-card-bottom">
            <div className="metric-strip">
              <div>
                <span>时长</span>
                <strong>{formatNumber(metrics?.durationSeconds, 2)}s</strong>
              </div>
              <div>
                <span>画幅</span>
                <strong>
                  {metrics?.width ?? "—"}×{metrics?.height ?? "—"}
                </strong>
              </div>
              <div>
                <span>帧率</span>
                <strong>{formatNumber(metrics?.fps, 0)}fps</strong>
              </div>
              <div>
                <span>文件</span>
                <strong>{formatBytes(metrics?.sizeBytes)}</strong>
              </div>
            </div>
            <Artifacts job={job} />
          </div>
        </div>

        <aside className="qa-card">
          <div className="qa-card-head">
            <div>
              <span className="mini-label">QUALITY GATE</span>
              <h3>验收记录</h3>
            </div>
            <span className={`qa-badge ${qa?.passed ? "pass" : "fail"}`}>
              {qa?.passed ? "通过" : "未通过"}
            </span>
          </div>
          {qa ? (
            <>
              <div className="qa-media-facts">
                <span>
                  视频 <b>{metrics?.videoCodec ?? "—"}</b>
                </span>
                <span>
                  音频 <b>{metrics?.audioCodec ?? "—"}</b> / {metrics?.audioChannels ?? "—"}ch
                </span>
                <span>
                  音量 <b>{formatNumber(metrics?.meanVolumeDb, 1)} dB</b>
                </span>
              </div>
              {qa.issues.length > 0 && (
                <div className="qa-issues">
                  <strong>需要修复</strong>
                  <ul>
                    {qa.issues.map((issue) => (
                      <li key={issue}>{issue}</li>
                    ))}
                  </ul>
                </div>
              )}
              <ul className="qa-checks">
                {qa.checks.map((check) => (
                  <QaCheckRow check={check} key={check.name} />
                ))}
              </ul>
              <p className="qa-footnote">
                机器检查覆盖时长、画幅、音轨、音量与抽帧；旁白语气、读音与观感仍请你播放确认。
              </p>
            </>
          ) : (
            <div className="qa-empty">
              <strong>没有验收报告</strong>
              <p>任务在生成验收记录前停止。请查看制作轨道中的运行记录。</p>
            </div>
          )}
        </aside>
      </div>

      {qa && qa.shots.length > 0 && (
        <div className="shots-panel">
          <div className="shots-heading">
            <div>
              <span className="mini-label">SHOT CHECK</span>
              <h3>四个镜头，逐镜抽帧</h3>
            </div>
            <span>抽帧来自最终 MP4，不是合成预览</span>
          </div>
          <div className="shots-grid">
            {qa.shots.map((shot, index) => {
              const frame = frames.find((item) => item.index === index + 1);
              return (
                <figure className="shot-card" key={shot.id}>
                  {frame ? (
                    <img src={frame.url} alt={`镜头 ${index + 1}：${shot.narration}`} />
                  ) : (
                    <div className="shot-no-frame">无抽帧</div>
                  )}
                  <figcaption>
                    <div className="shot-meta">
                      <span>SHOT {String(index + 1).padStart(2, "0")}</span>
                      <span>{shot.kind}</span>
                      <span>{formatNumber(shot.durationSeconds, 2)}s</span>
                    </div>
                    <p>{shot.narration}</p>
                  </figcaption>
                </figure>
              );
            })}
          </div>
        </div>
      )}

      {job.finalMessage && (
        <div className="delivery-note">
          <div className="delivery-mark">交</div>
          <div>
            <span className="mini-label">FROM THE AGENT</span>
            <h3>智能体交付说明</h3>
            <p>{job.finalMessage}</p>
          </div>
        </div>
      )}
    </section>
  );
}

export default function App() {
  const [material, setMaterial] = useState("");
  const [exampleMaterial, setExampleMaterial] = useState("");
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [job, setJob] = useState<JobSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const workbenchRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([api.health(), api.example(), api.latest()])
      .then(([healthResult, exampleResult, latestResult]) => {
        if (!alive) return;
        setHealth(healthResult);
        setExampleMaterial(exampleResult.material);
        setMaterial(exampleResult.material);
        setJob(latestResult.job);
      })
      .catch((error: unknown) => {
        if (!alive) return;
        setBootError(error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const active =
    job !== null && (job.status === "queued" || job.status === "running");

  useEffect(() => {
    if (!job || !active) return;
    const jobId = job.id;
    const timer = window.setInterval(async () => {
      try {
        const result = await api.job(jobId);
        setJob(result.job);
      } catch {
        // Keep polling; a transient read failure should not hide the job.
      }
    }, 900);
    return () => window.clearInterval(timer);
  }, [job?.id, active]);

  const wordCount = useMemo(() => material.trim().length, [material]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!material.trim() || active || submitting) return;
    setSubmitting(true);
    setFormError(null);
    try {
      const result = await api.createJob(material);
      setJob(result.job);
      window.setTimeout(() => {
        workbenchRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
    } catch (error: unknown) {
      setFormError(error instanceof Error ? error.message : String(error));
    } finally {
      setSubmitting(false);
    }
  }

  const status: JobStatus | "idle" = job?.status ?? "idle";
  const stageLabel = job ? STAGE_LABELS[job.stage] : "等待素材";
  const statusLabel = job ? STATUS_LABELS[job.status] : "准备就绪";
  const showResult = job && (job.status === "completed" || job.status === "failed");

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="/" aria-label="声画间首页">
          <BrandMark />
          <span className="brand-text">
            <strong>声画间</strong>
            <small>HYPERFRAMES VIDEO AGENT</small>
          </span>
        </a>
        <div className="top-pills" aria-label="运行环境">
          <span className={`pill ${health?.ok === false ? "pill-bad" : ""}`}>
            <i />
            {health?.ok === false ? "配置缺失" : health ? "服务就绪" : loading ? "连接中" : "状态未知"}
          </span>
          <span className="pill pill-quiet">Pi {health?.pi ?? "1.12.0"}</span>
          <span className="pill pill-quiet">HyperFrames {health?.hyperframes ?? "0.10.78"}</span>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow">
              <span className="eyebrow-box">BAILIAN × PI</span>
              <span>从素材到微课，全程可验收</span>
            </div>
            <h1>
              把一段素材，
              <br />
              交给一支
              <br />
              <span className="marker">会做视频</span>的智能体。
            </h1>
            <p className="hero-lede">
              它先写分镜，再自检修订；逐镜调用百炼配音，按真实音频时长编排 HyperFrames
              画面；渲染之后还会做机器验收。你只负责给出素材，然后播放确认。
            </p>
            <div className="hero-stats">
              <div>
                <strong>4</strong>
                <span>镜头，一镜一事</span>
              </div>
              <div>
                <strong>15–25<small>s</small></strong>
                <span>由实测配音定轴</span>
              </div>
              <div>
                <strong>1080<small>p</small></strong>
                <span>16:9 · 30fps</span>
              </div>
            </div>
          </div>
          <HeroArt />
        </section>

        {!health?.ok && health && (
          <div className="config-warning" role="alert">
            <strong>百炼配置未完成</strong>
            <span>
              缺少：{health.missing.join("、")}。请在本机 .env 中补齐并重启服务。
            </span>
          </div>
        )}
        {bootError && (
          <div className="config-warning" role="alert">
            <strong>应用连接失败</strong>
            <span>{bootError}</span>
          </div>
        )}

        <section className="workbench" id="workbench" ref={workbenchRef}>
          <form className="input-card" onSubmit={submit}>
            <div className="card-heading">
              <span className="panel-index">01</span>
              <div>
                <h2>给它素材</h2>
                <p>主题说明、课程讲义或产品卖点都可以。剩下的交给它。</p>
              </div>
            </div>
            <label className="sr-only" htmlFor="material">
              视频素材
            </label>
            <textarea
              id="material"
              maxLength={20000}
              onChange={(event) => setMaterial(event.target.value)}
              placeholder="粘贴一段你想讲清楚的内容……"
              spellCheck={false}
              value={material}
            />
            <div className="input-meta">
              <span>{wordCount.toLocaleString("zh-CN")} / 20,000 字符</span>
              <button
                className="text-button"
                onClick={() => setMaterial(exampleMaterial)}
                type="button"
              >
                ↺ 恢复示例素材
              </button>
            </div>
            <div className="input-foot">
              <div className="cost-note">
                <span className="cost-dot" />
                <span>真实调用百炼文本模型与 TTS，每次生成会产生少量费用。</span>
              </div>
              <button
                className="submit-button"
                disabled={!material.trim() || active || submitting || health?.ok === false}
                type="submit"
              >
                {submitting ? (
                  <>
                    <span className="spinner" />
                    正在提交…
                  </>
                ) : active ? (
                  <>
                    <span className="spinner" />
                    智能体制作中…
                  </>
                ) : (
                  <>
                    交给智能体
                    <span className="arrow">→</span>
                  </>
                )}
              </button>
            </div>
            {formError && (
              <div className="form-error" role="alert">
                {formError}
              </div>
            )}
          </form>

          <div className="run-card">
            <div className="run-head">
              <div className="card-heading card-heading-dark">
                <span className="panel-index">02</span>
                <div>
                  <h2>制作轨道</h2>
                  <p>{job ? job.title : "等待素材入站"}</p>
                </div>
              </div>
              <span className={`status-pill status-${status}`}>
                <i />
                {statusLabel}
              </span>
            </div>
            <div className="current-stage" aria-live="polite">
              <span>当前阶段</span>
              <strong>{stageLabel}</strong>
            </div>
            <Steps job={job} />
            <div className="log-head">
              <span>AGENT TRACE</span>
              <span>{job ? `${job.events.length} 条记录` : "Pi 嵌入式会话"}</span>
            </div>
            {job ? (
              <EventLog job={job} />
            ) : (
              <div className="empty-run">
                <div className="empty-orb">
                  <span>声</span>
                  <span>画</span>
                </div>
                <strong>还没有开始制作</strong>
                <p>提交素材后，这里会实时显示分镜、配音、渲染与验收的每一步。</p>
              </div>
            )}
          </div>
        </section>

        {showResult && <ResultSection job={job} />}

        <footer className="footer">
          <div>
            <BrandMark />
            <span>声画间 · 本地运行的视频智能体</span>
          </div>
          <div>
            <span>API Key 只在服务端读取</span>
            <span>成片最终由你试听确认</span>
          </div>
        </footer>
      </main>
    </div>
  );
}
