import path from "node:path";

import { defineConfig } from "vitest/config";

const r = (p: string): string => path.resolve(import.meta.dirname, p);

export default defineConfig({
  test: {
    env: {
      API_PASSWORD: "",
      CHAT_API_KEY: "",
      EMBED_API_KEY: "",
      RERANK_API_KEY: "",
      LANGFUSE_SECRET_KEY: "",
      MILVUS_URI: "",
    },
    maxWorkers: 4,
    hookTimeout: 60_000,
    testTimeout: 30_000,
  },
  resolve: {
    alias: {
      "#": r("src"),
      "#generated": r("generated"),
      "#scripts": r("scripts"),
      "#tests": r("tests"),
    },
  },
});
