import type { HealthInfo, JobSnapshot } from "./types";

export async function fetchJson<T>(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(input, init);
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    const message =
      payload &&
      typeof payload === "object" &&
      "error" in payload &&
      typeof (payload as { error?: unknown }).error === "string"
        ? (payload as { error: string }).error
        : `请求失败（${response.status}）`;
    throw new Error(message);
  }
  return payload as T;
}

export const api = {
  health: () => fetchJson<HealthInfo>("/api/health"),
  example: () => fetchJson<{ material: string; source: string }>("/api/example"),
  latest: () => fetchJson<{ job: JobSnapshot | null }>("/api/jobs/latest"),
  job: (id: string) => fetchJson<{ job: JobSnapshot }>(`/api/jobs/${id}`),
  createJob: (material: string) =>
    fetchJson<{ job: JobSnapshot }>("/api/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ material }),
    }),
};
