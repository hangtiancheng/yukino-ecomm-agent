import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

function findPackageRoot(start: string): string {
  let dir = start;
  while (!fs.existsSync(path.join(dir, "package.json"))) {
    const parent = path.dirname(dir);
    if (parent === dir) {
      return path.dirname(start);
    }
    dir = parent;
  }
  return dir;
}

const ROOT = findPackageRoot(path.dirname(fileURLToPath(import.meta.url)));
const ENV_FILE = path.join(ROOT, ".env");

if (process.env.VITEST !== "true" && fs.existsSync(ENV_FILE)) {
  process.loadEnvFile(ENV_FILE);
}

const str = (name: string, fallback = ""): string =>
  (process.env[name] ?? fallback).trim();
export const num = (name: string, fallback: number): number => {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") {
    return fallback;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    throw new Error(`${name} must be a finite number`);
  }
  return parsed;
};
export const bool = (name: string, fallback: boolean): boolean => {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") {
    return fallback;
  }
  const normalized = raw.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) {
    return true;
  }
  if (["0", "false", "no", "off"].includes(normalized)) {
    return false;
  }
  throw new Error(`${name} must be a boolean`);
};

function integer(
  name: string,
  fallback: number,
  min = 1,
  max = Number.MAX_SAFE_INTEGER,
): number {
  const value = num(name, fallback);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer in [${min}, ${max}]`);
  }
  return value;
}

function ratio(name: string, fallback: number): number {
  const value = num(name, fallback);
  if (value < 0 || value > 1) {
    throw new Error(`${name} must be in [0, 1]`);
  }
  return value;
}

function seconds(name: string, fallback: number, allowZero = false): number {
  const value = num(name, fallback);
  if (value < 0 || (!allowZero && value === 0) || value * 1000 > 2147483647) {
    throw new Error(name + " must be a valid timeout in seconds");
  }
  return value;
}

function rerankProtocol(): string {
  const protocol = str("RERANK_PROTOCOL", "jina").toLowerCase();
  if (protocol !== "jina" && protocol !== "dashscope") {
    throw new Error("RERANK_PROTOCOL must be jina or dashscope");
  }
  return protocol;
}

export const settings = {
  root: ROOT,

  chatModel: str("CHAT_MODEL"),
  chatBaseUrl: str("CHAT_BASE_URL"),
  chatApiKey: str("CHAT_API_KEY"),
  chatThinking: str("CHAT_THINKING"),
  chatReasoningEffort: str("CHAT_REASONING_EFFORT"),
  chatReasoningSplit: str("CHAT_REASONING_SPLIT"),

  embedBaseUrl: str(
    "EMBED_BASE_URL",
    "https://maas.aliyuncs.com/compatible-mode/v1",
  ),
  embedApiKey: str("EMBED_API_KEY"),
  embedModel: str("EMBED_MODEL", "qwen3.7-text-embedding-flash"),

  rerankBaseUrl: str(
    "RERANK_BASE_URL",
    "https://maas.aliyuncs.com/compatible-mode/v1",
  ),
  rerankApiKey: str("RERANK_API_KEY"),
  rerankModel: str("RERANK_MODEL", "qwen3.7-text-rerank"),
  rerankProtocol: rerankProtocol(),

  tokenBudget: integer("TOKEN_BUDGET", 2000),

  databaseUrl: str("DATABASE_URL", "postgresql://127.0.0.1:5432/yukino_agent2"),
  checkpointerDbUrl: str(
    "CHECKPOINTER_DB_URL",
    "postgresql://127.0.0.1:5432/yukino_agent2_checkpoints",
  ),

  recallTopK: integer("RECALL_TOP_K", 50),
  rerankTopK: integer("RERANK_TOP_K", 10),
  subquerySplit: bool("SUBQUERY_SPLIT", true),
  rerankMinScore: ratio("RERANK_MIN_SCORE", 0.3),

  milvusUri: str("MILVUS_URI"),
  milvusToken: str("MILVUS_TOKEN"),
  milvusCollection: str("MILVUS_COLLECTION", "knowledge"),

  maxAgentSteps: integer("MAX_AGENT_STEPS", 6),

  intentModel: str("INTENT_MODEL"),
  intentBaseUrl: str("INTENT_BASE_URL"),
  intentApiKey: str("INTENT_API_KEY"),
  intentSmallModel: str("INTENT_SMALL_MODEL"),
  intentMode: str("INTENT_MODE", "accuracy"),
  intentConfThreshold: ratio("INTENT_CONF_THRESHOLD", 0.6),
  summaryModel: str("SUMMARY_MODEL"),
  summaryBaseUrl: str("SUMMARY_BASE_URL"),
  summaryApiKey: str("SUMMARY_API_KEY"),

  contextWindowMaxTokens: integer("CONTEXT_WINDOW_MAX_TOKENS", 0, 0),
  modelContextWindow: integer("MODEL_CONTEXT_WINDOW", 0, 0),
  contextBudgetTurns: integer("CONTEXT_BUDGET_TURNS", 20),
  maxUserInputTokens: integer("MAX_USER_INPUT_TOKENS", 2000),
  maxOutputTokens: integer("MAX_OUTPUT_TOKENS", 10000),
  systemPromptTokens: integer("SYSTEM_PROMPT_TOKENS", 700),
  evidenceTokensPerChunk: integer("EVIDENCE_TOKENS_PER_CHUNK", 160),
  layer1Ratio: ratio("LAYER1_RATIO", 0.7),
  layer2ReplyKeepChars: integer("LAYER2_REPLY_KEEP_CHARS", 60),
  layer2ToolKeepTokens: integer("LAYER2_TOOL_KEEP_TOKENS", 200),
  toolResultMaxTokens: integer("TOOL_RESULT_MAX_TOKENS", 3000),
  agentStepAiTokens: integer("AGENT_STEP_AI_TOKENS", 500),
  summaryInjectSegments: integer("SUMMARY_INJECT_SEGMENTS", 3),
  summaryTokensPerSegment: integer("SUMMARY_TOKENS_PER_SEGMENT", 250),
  budgetSafetyMargin: integer("BUDGET_SAFETY_MARGIN", 1000),
  enCharsPerToken: integer("EN_CHARS_PER_TOKEN", 4),

  mcpLogisticsUrl: str("MCP_LOGISTICS_URL", "http://127.0.0.1:8101/mcp"),
  mcpAftersalesUrl: str("MCP_AFTERSALES_URL", "http://127.0.0.1:8102/mcp"),
  toolDefaultTimeout: seconds("TOOL_DEFAULT_TIMEOUT", 5.0),
  mcpToolTimeout: seconds("MCP_TOOL_TIMEOUT", 10.0),
  toolMaxRetries: integer("TOOL_MAX_RETRIES", 2, 0),
  demoTicketDelaySeconds: seconds("DEMO_TICKET_DELAY_SECONDS", 0.0, true),

  langfusePublicKey: str("LANGFUSE_PUBLIC_KEY"),
  langfuseSecretKey: str("LANGFUSE_SECRET_KEY"),
  langfuseBaseUrl: str("LANGFUSE_BASE_URL"),

  evidenceConfidenceThreshold: ratio("EVIDENCE_CONFIDENCE_THRESHOLD", 0.26),

  apiPassword: str("API_PASSWORD"),
  host: str("HOST", "127.0.0.1"),
  port: integer("PORT", 8000, 1, 65535),
};

export function embeddingsEnabled(): boolean {
  return settings.embedApiKey !== "";
}

export function rerankEnabled(): boolean {
  return settings.rerankApiKey !== "";
}

export function missingRuntimeConfig(): string[] {
  const required: [string, string][] = [
    ["CHAT_MODEL", settings.chatModel],
    ["CHAT_BASE_URL", settings.chatBaseUrl],
    ["CHAT_API_KEY", settings.chatApiKey],
  ];
  return required.filter(([, value]) => !value).map(([key]) => key);
}
