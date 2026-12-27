import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { ModelRuntime } from "@earendil-works/pi-coding-agent";
import type { AppConfig } from "../config.js";

export const BAILIAN_PROVIDER_ID = "bailian";

export interface BailianModelRuntime {
  runtime: ModelRuntime;
  model: NonNullable<ReturnType<ModelRuntime["getModel"]>>;
  modelsPath: string;
}

/**
 * Build a Pi models.json for the OpenAI-compatible DashScope endpoint.
 * The API key is never written here: Pi receives it through setRuntimeApiKey.
 */
export function bailianModelsConfig(config: AppConfig): Record<string, unknown> {
  return {
    $schema: "https://pi.dev/schemas/models.schema.json",
    providers: {
      [BAILIAN_PROVIDER_ID]: {
        name: "Alibaba Cloud Model Studio",
        baseUrl: config.textBaseUrl,
        api: "openai-completions",
        apiKey: "$DASHSCOPE_API_KEY",
        compat: {
          supportsDeveloperRole: false,
          supportsReasoningEffort: false,
        },
        models: [
          {
            id: config.textModel,
            name: config.textModel,
            reasoning: false,
            input: ["text"],
            contextWindow: 128000,
            maxTokens: 8192,
          },
        ],
      },
    },
  };
}

export async function createBailianRuntime(
  config: AppConfig,
  stateDir: string,
): Promise<BailianModelRuntime> {
  if (!config.dashscopeApiKey) throw new Error("缺少本地配置 DASHSCOPE_API_KEY");

  await mkdir(stateDir, { recursive: true });
  const modelsPath = path.join(stateDir, "models.json");
  await writeFile(
    modelsPath,
    `${JSON.stringify(bailianModelsConfig(config), null, 2)}\n`,
    "utf8",
  );

  const runtime = await ModelRuntime.create({
    authPath: path.join(stateDir, "auth.json"),
    modelsPath,
  });
  await runtime.setRuntimeApiKey(BAILIAN_PROVIDER_ID, config.dashscopeApiKey);

  const model = runtime.getModel(BAILIAN_PROVIDER_ID, config.textModel);
  if (!model) {
    throw new Error(
      `Pi 未能加载百炼模型 ${BAILIAN_PROVIDER_ID}/${config.textModel}`,
    );
  }
  return { runtime, model, modelsPath };
}
