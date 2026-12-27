import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  createAgentSession,
  SessionManager,
  SettingsManager,
} from "@earendil-works/pi-coding-agent";
import { loadConfig, missingBailianConfig } from "../src/config.js";
import { createBailianRuntime } from "../src/pi/runtime.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const missing = missingBailianConfig(config);
  if (missing.length > 0) {
    console.error(`本地配置缺少：${missing.join("、")}`);
    process.exitCode = 2;
    return;
  }

  const stateDir = path.join(config.projectRoot, ".tmp", "pi-preflight");
  const workspace = path.join(stateDir, "workspace");
  await mkdir(workspace, { recursive: true });
  await writeFile(
    path.join(workspace, "hello.txt"),
    "BAILIAN_PI_TOOL_OK\n",
    "utf8",
  );

  console.log(`在 Pi 会话中检查百炼模型：${config.textModel}`);
  const { runtime, model } = await createBailianRuntime(
    config,
    path.join(stateDir, "runtime"),
  );
  const settingsManager = SettingsManager.inMemory({
    compaction: { enabled: false },
    retry: { enabled: true, maxRetries: 1 },
  });
  const { session } = await createAgentSession({
    cwd: workspace,
    agentDir: path.join(stateDir, "agent"),
    model,
    thinkingLevel: "off",
    modelRuntime: runtime,
    tools: ["read", "ls"],
    sessionManager: SessionManager.inMemory(workspace),
    settingsManager,
  });

  const tools: string[] = [];
  let readArgs = "";
  let readResult = "";
  let readIsError = false;
  let streamedText = "";
  const unsubscribe = session.subscribe((event) => {
    if (event.type === "tool_execution_start") {
      tools.push(event.toolName);
      if (event.toolName === "read") {
        readArgs = JSON.stringify(event.args);
      }
    } else if (event.type === "tool_execution_end" && event.toolName === "read") {
      readIsError = event.isError;
      readResult = JSON.stringify(event.result).slice(0, 600);
    } else if (
      event.type === "message_update" &&
      event.assistantMessageEvent.type === "text_delta"
    ) {
      streamedText += event.assistantMessageEvent.delta;
    }
  });
  const watchdog = setTimeout(() => void session.abort(), 150_000);
  try {
    await session.prompt(
      "Use the read tool to read hello.txt in the current directory. Reply with only its exact contents.",
    );
  } finally {
    clearTimeout(watchdog);
    unsubscribe();
  }

  const finalText = session.getLastAssistantText() ?? streamedText;
  for (const [index, message] of session.messages.entries()) {
    const content = JSON.stringify(message).replace(/\s+/g, " ");
    console.log(`Pi 消息 ${index}：${content.slice(0, 360)}`);
  }
  session.dispose();

  console.log(`Pi 发起的工具调用：${tools.join(", ") || "(none)"}`);
  console.log(`read 参数：${readArgs || "(none)"}`);
  console.log(`read 错误：${readIsError}`);
  console.log(`read 结果摘要：${readResult || "(none)"}`);
  console.log(`Pi 最终回复：${finalText.trim()}`);
  if (!tools.includes("read")) {
    throw new Error("Pi 会话没有调用 read 工具，工具调用链路未验证通过");
  }
  if (!finalText.includes("BAILIAN_PI_TOOL_OK")) {
    throw new Error("Pi 会话未读回 hello.txt 的预期内容");
  }
  console.log("Pi 嵌入会话 + 百炼模型 + 工具调用：通过");
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Pi 预检失败：${message}`);
  process.exitCode = 1;
});
