import "dotenv/config";
import path from "node:path";
import { synthesizeSpeech } from "../src/bailian/tts.js";
import {
  loadConfig,
  missingBailianConfig,
  safeProviderMessage,
} from "../src/config.js";

interface ChatCompletion {
  choices?: Array<{
    message?: {
      content?: string | null;
      tool_calls?: Array<{
        function?: { name?: string; arguments?: string };
      }>;
    };
  }>;
  error?: { message?: string };
  usage?: { total_tokens?: number };
}

async function main(): Promise<void> {
  const config = loadConfig();
  const missing = missingBailianConfig(config);
  if (missing.length > 0) {
    console.error(
      `本地配置缺少：${missing.join("、")}。请填写项目根目录的 .env，然后重新运行。`,
    );
    process.exitCode = 2;
    return;
  }

  console.log(`检查文本模型与工具调用：${config.textModel}`);
  const textResponse = await fetch(`${config.textBaseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.dashscopeApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: config.textModel,
      messages: [
        {
          role: "system",
          content:
            "You are a capability probe. You must call the provided echo_text tool exactly once.",
        },
        {
          role: "user",
          content: "Call echo_text with the exact text: bailian-tool-call-ok",
        },
      ],
      tools: [
        {
          type: "function",
          function: {
            name: "echo_text",
            description: "Echo the supplied text.",
            parameters: {
              type: "object",
              properties: { text: { type: "string" } },
              required: ["text"],
              additionalProperties: false,
            },
          },
        },
      ],
      tool_choice: {
        type: "function",
        function: { name: "echo_text" },
      },
      max_tokens: 128,
    }),
    signal: AbortSignal.timeout(90_000),
  });
  const rawText = await textResponse.text();
  let textData: ChatCompletion;
  try {
    textData = JSON.parse(rawText) as ChatCompletion;
  } catch {
    throw new Error(`文本模型返回了无法解析的内容（HTTP ${textResponse.status}）`);
  }
  if (!textResponse.ok) {
    throw new Error(
      `文本模型请求失败（HTTP ${textResponse.status}）: ${safeProviderMessage(rawText)}`,
    );
  }
  const call = textData.choices?.[0]?.message?.tool_calls?.[0]?.function;
  if (!call || call.name !== "echo_text") {
    throw new Error(
      `文本模型未按要求发起工具调用。返回内容：${safeProviderMessage(rawText) || "(empty)"}`,
    );
  }
  console.log(`文本模型工具调用：通过（${call.name} ${call.arguments ?? ""}）`);

  console.log(`检查百炼 TTS：${config.ttsModel} / ${config.ttsVoice}`);
  const result = await synthesizeSpeech({
    text: "许愿可以开始，验收才能交付。",
    outputPath: path.join(config.runsDir, "preflight", "voice-check.mp3"),
    config,
  });
  console.log(
    `百炼 TTS：通过（${result.durationSeconds.toFixed(2)} 秒，${result.characters} 字符）`,
  );
  console.log(`试听文件：${result.path}`);
  console.log("预检通过；没有输出或保存明文密钥。");
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`预检失败：${message}`);
  process.exitCode = 1;
});
