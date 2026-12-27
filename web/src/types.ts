export type JobStatus = "queued" | "running" | "completed" | "failed";

export type JobStage =
  | "queued"
  | "storyboard"
  | "voice"
  | "build"
  | "check"
  | "render"
  | "qa"
  | "completed"
  | "failed";

export type UiEventType =
  | "stage"
  | "assistant"
  | "tool_start"
  | "tool_end"
  | "info"
  | "error";

export interface UiEvent {
  id: number;
  at: string;
  type: UiEventType;
  stage: JobStage;
  message: string;
  tool?: string;
}

export interface JobArtifacts {
  videoUrl?: string;
  qaUrl?: string;
  storyboardUrl?: string;
  storyboardV1Url?: string;
  critiqueUrl?: string;
  audioManifestUrl?: string;
  frames?: Array<{ index: number; shotId: string; url: string }>;
}

export interface QaCheck {
  name: string;
  passed: boolean;
  detail: string;
}

export interface QaShot {
  id: string;
  kind: string;
  narration: string;
  startSeconds: number;
  durationSeconds: number;
  frame: string | null;
}

export interface QaSummary {
  passed: boolean;
  checkedAt: string;
  issues: string[];
  warnings: string[];
  metrics: {
    durationSeconds?: number;
    width?: number;
    height?: number;
    fps?: number;
    videoCodec?: string;
    audioCodec?: string;
    audioChannels?: number;
    sizeBytes?: number;
    meanVolumeDb?: number;
    maxVolumeDb?: number;
    totalFrames?: number;
  };
  checks: QaCheck[];
  shots: QaShot[];
}

export interface JobSnapshot {
  id: string;
  status: JobStatus;
  stage: JobStage;
  createdAt: string;
  updatedAt: string;
  title: string;
  materialPreview: string;
  error?: string;
  events: UiEvent[];
  artifacts: JobArtifacts;
  qa?: QaSummary;
  finalMessage?: string;
}

export interface HealthInfo {
  ok: boolean;
  missing: string[];
  textModel: string;
  ttsModel: string;
  ttsVoice: string;
  hyperframes: string;
  pi: string;
}
