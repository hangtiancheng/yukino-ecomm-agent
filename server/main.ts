#!/usr/bin/env node

import { spawn, spawnSync } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const LOG_DIR = path.join(ROOT, "log");
const DATA_DIR = path.join(ROOT, "data");
const NODE = [process.execPath];

interface Service {
  description: string;
  script: string;
  port: number;
}

interface Command {
  description: string;
  run: (extraArgs: string[]) => void | Promise<void>;
}

const SERVICES: Record<string, Service> = {
  "mcp-logistics": {
    description: "the logistics MCP server (:8101)",
    script: path.join(ROOT, "src/mcp-servers/logistics.ts"),
    port: 8101,
  },
  "mcp-aftersales": {
    description: "the after-sales MCP server (:8102)",
    script: path.join(ROOT, "src/mcp-servers/aftersales.ts"),
    port: 8102,
  },
};

const sleep = (ms: number): Promise<void> =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

function runForeground(argv: string[]): void {
  const result = spawnSync(argv[0], argv.slice(1), {
    cwd: ROOT,
    stdio: "inherit",
  });
  if (result.error) {
    console.error(
      `Failed to start: ${argv.join(" ")} (${result.error.message})`,
    );
    process.exitCode = 1;
    return;
  }
  if (typeof result.status === "number") {
    process.exitCode = result.status;
  } else if (result.signal) {
    process.exitCode = 1;
  }
}

const task = (description: string, argv: string[]): Command => ({
  description,
  run: (extraArgs: string[]): void => {
    runForeground([...argv, ...extraArgs]);
  },
});

const taskWithDefault = (
  description: string,
  argv: string[],
  flag: string,
  value: string,
): Command => ({
  description,
  run: (extraArgs: string[]): void => {
    const defaults: string[] = extraArgs.includes(flag) ? [] : [flag, value];
    runForeground([...argv, ...defaults, ...extraArgs]);
  },
});

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function ownedPid(name: string): number | undefined {
  const file = path.join(DATA_DIR, name + ".pid");
  if (!fs.existsSync(file)) {
    return;
  }
  const raw = fs.readFileSync(file, "utf8").trim();
  const pid = Number(raw);
  if (
    !/^[1-9]\d*$/.test(raw) ||
    !Number.isSafeInteger(pid) ||
    pid <= 1 ||
    !isAlive(pid)
  ) {
    return;
  }
  const result = spawnSync("ps", ["-p", raw, "-o", "args="], {
    encoding: "utf8",
  });
  if (
    result.status !== 0 ||
    result.stdout.trim() !== process.execPath + " " + SERVICES[name].script
  ) {
    throw new Error(
      "Cannot verify the owner of " +
        file +
        ". Check the PID file before retrying.",
    );
  }
  return pid;
}

async function healthy(service: Service, pid: number): Promise<boolean> {
  try {
    const res = await fetch(
      "http://127.0.0.1:" + String(service.port) + "/healthz",
      { signal: AbortSignal.timeout(1000), redirect: "error" },
    );
    return res.ok && (await res.text()) === String(pid);
  } catch {
    return false;
  }
}

async function daemonUp(name: string, service: Service): Promise<void> {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const pidFile = path.join(DATA_DIR, name + ".pid");
  const pid = ownedPid(name);
  if (pid) {
    if (!(await healthy(service, pid))) {
      throw new Error(name + " is running but unhealthy. Check its log.");
    }
    console.log(name + " already running (" + String(pid) + ")");
    return;
  }
  fs.rmSync(pidFile, { force: true });
  const logFile = path.join(LOG_DIR, name + ".log");
  const fd = fs.openSync(logFile, "w");
  let child: ChildProcess;
  try {
    child = spawn(process.execPath, [service.script], {
      env: { ...process.env, PORT: String(service.port) },
      cwd: ROOT,
      detached: true,
      stdio: ["ignore", fd, fd],
    });
  } finally {
    fs.closeSync(fd);
  }
  child.once("error", (error) => {
    console.error(error.message);
  });
  if (!child.pid) {
    throw new Error("Cannot launch " + name);
  }
  const childPid = child.pid;
  let recorded = false;
  try {
    fs.writeFileSync(pidFile, String(childPid), { flag: "wx" });
    recorded = true;
    const deadline = Date.now() + 15000;
    while (
      Date.now() < deadline &&
      child.exitCode === null &&
      child.signalCode === null
    ) {
      if (await healthy(service, childPid)) {
        child.unref();
        console.log(
          name +
            " ready on 127.0.0.1:" +
            String(service.port) +
            " (" +
            String(childPid) +
            ")",
        );
        return;
      }
      await sleep(200);
    }
    throw new Error("Failed to start " + name + ". See " + logFile);
  } catch (error) {
    child.kill();
    if (recorded) {
      fs.rmSync(pidFile, { force: true });
    }
    throw error;
  }
}

function daemonDown(name: string): void {
  const pid = ownedPid(name);
  if (pid) {
    process.kill(pid, "SIGTERM");
  }
  fs.rmSync(path.join(DATA_DIR, name + ".pid"), { force: true });
  console.log(name + " stopped");
}

async function mcpUp(): Promise<void> {
  const existing = ownedPid("mcp-logistics");
  await daemonUp("mcp-logistics", SERVICES["mcp-logistics"]);
  try {
    await daemonUp("mcp-aftersales", SERVICES["mcp-aftersales"]);
  } catch (error) {
    if (!existing) {
      daemonDown("mcp-logistics");
    }
    throw error;
  }
}

const MILVUS_COMPOSE_DIR = path.join(ROOT, "deploy", "milvus");
const MILVUS_HEALTHZ_URL = "http://127.0.0.1:9091/healthz";
const MILVUS_INSTALL_HINT = [
  "No Milvus Standalone install found on this machine. Install one of:",
  "  1) RPM/DEB package (systemd service) — download milvus_<ver>-1_<arch>.deb/.rpm from the",
  "     Milvus releases page, `apt install -y ./milvus_*.deb` (or `yum install -y ./milvus_*.rpm`),",
  "     which installs the milvus.service systemd unit this command drives;",
  "  2) Docker — install Docker, then this command runs the vendored compose file",
  `     ${path.relative(ROOT, MILVUS_COMPOSE_DIR)}/docker-compose.yml (etcd + MinIO + standalone).`,
].join("\n");

function milvusBackend(): "systemd" | "docker" | null {
  const unit = spawnSync("systemctl", ["cat", "milvus.service"], {
    stdio: "ignore",
  });
  if (unit.status === 0) {
    return "systemd";
  }
  const docker = spawnSync("docker", ["compose", "version"], {
    stdio: "ignore",
  });
  if (
    docker.status === 0 &&
    fs.existsSync(path.join(MILVUS_COMPOSE_DIR, "docker-compose.yml"))
  ) {
    return "docker";
  }
  return null;
}

function systemctlArgv(...args: string[]): [string, string[]] {
  const isRoot = typeof process.getuid === "function" && process.getuid() === 0;
  return isRoot ? ["systemctl", args] : ["sudo", ["-n", "systemctl", ...args]];
}

async function waitForHealthz(
  url: string,
  timeoutMs: number,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2_000) });
      if (res.status === 200) {
        return true;
      }
    } catch {
      /* not healthy yet */
    }
    await sleep(1_000);
  }
  return false;
}

function runChecked(argv: string[], failureMsg: string): boolean {
  const result = spawnSync(argv[0], argv.slice(1), {
    cwd: ROOT,
    stdio: "inherit",
  });
  if (result.error || result.status !== 0) {
    console.error(`${failureMsg}: ${argv.join(" ")}`);
    if (result.error) {
      console.error(result.error.message);
    }
    return false;
  }
  return true;
}

async function milvusUp(): Promise<void> {
  if (await waitForHealthz(MILVUS_HEALTHZ_URL, 3_000)) {
    console.log(
      "Milvus Standalone already running (healthz OK; gRPC on 127.0.0.1:19530)",
    );
    return;
  }
  const backend = milvusBackend();
  if (backend === null) {
    console.error(MILVUS_INSTALL_HINT);
    process.exitCode = 1;
    return;
  }
  let started: boolean;
  if (backend === "systemd") {
    const [cmd, args] = systemctlArgv("start", "milvus");
    started = runChecked([cmd, ...args], "Failed to start milvus.service");
  } else {
    console.log("Starting Milvus via docker compose (deploy/milvus)...");
    started = runChecked(
      [
        "docker",
        "compose",
        "-f",
        path.join(MILVUS_COMPOSE_DIR, "docker-compose.yml"),
        "up",
        "-d",
      ],
      "docker compose up failed",
    );
  }
  if (!started) {
    process.exitCode = 1;
    return;
  }
  console.log("Waiting for Milvus to become healthy (up to 3 minutes)...");
  const healthy = await waitForHealthz(MILVUS_HEALTHZ_URL, 180_000);
  if (!healthy) {
    console.error(
      backend === "systemd"
        ? "Milvus did not become healthy; check `systemctl status milvus` and journalctl -u milvus"
        : "Milvus did not become healthy; check `docker compose -f deploy/milvus/docker-compose.yml logs standalone`",
    );
    process.exitCode = 1;
    return;
  }
  console.log(
    "Milvus Standalone started: gRPC 127.0.0.1:19530, WebUI http://127.0.0.1:9091/webui/",
  );
  console.log(
    "Then set MILVUS_URI=http://127.0.0.1:19530 in .env (and restart the Node server).",
  );
}

function milvusDown(): void {
  const backend = milvusBackend();
  if (backend === null) {
    console.error(MILVUS_INSTALL_HINT);
    process.exitCode = 1;
    return;
  }
  let stopped: boolean;
  if (backend === "systemd") {
    const [cmd, args] = systemctlArgv("stop", "milvus");
    stopped = runChecked([cmd, ...args], "Failed to stop milvus.service");
  } else {
    const result = spawnSync(
      "docker",
      [
        "compose",
        "-f",
        path.join(MILVUS_COMPOSE_DIR, "docker-compose.yml"),
        "down",
      ],
      { cwd: ROOT, stdio: "inherit" },
    );
    stopped = !result.error && result.status === 0;
    if (!stopped) {
      console.error("docker compose down failed");
    }
  }
  if (!stopped) {
    process.exitCode = 1;
    return;
  }
  console.log("Milvus Standalone stopped");
}

const LANGFUSE_COMPOSE = path.join(
  ROOT,
  "deploy",
  "langfuse",
  "docker-compose.yml",
);
const LANGFUSE_PROJECT = "yukino-langfuse";
const LANGFUSE_HEALTH_URL = "http://localhost:3000/api/public/health";

async function langfuseUp(): Promise<void> {
  if (await waitForHealthz(LANGFUSE_HEALTH_URL, 3_000)) {
    console.log("Langfuse already running: http://localhost:3000");
    return;
  }
  const docker = spawnSync("docker", ["compose", "version"], {
    stdio: "ignore",
  });
  if (docker.status !== 0 || !fs.existsSync(LANGFUSE_COMPOSE)) {
    console.error(
      "Docker (with the compose plugin) is required to run the vendored Langfuse stack",
    );
    process.exitCode = 1;
    return;
  }
  const started = runChecked(
    [
      "docker",
      "compose",
      "-p",
      LANGFUSE_PROJECT,
      "-f",
      LANGFUSE_COMPOSE,
      "up",
      "-d",
    ],
    "docker compose up failed",
  );
  if (!started) {
    process.exitCode = 1;
    return;
  }
  console.log(
    "Waiting for Langfuse to become healthy (first boot takes ~2-3 minutes)...",
  );
  const healthy = await waitForHealthz(LANGFUSE_HEALTH_URL, 240_000);
  if (!healthy) {
    console.error(
      `Langfuse did not become healthy; check \`docker compose -p ${LANGFUSE_PROJECT} -f deploy/langfuse/docker-compose.yml logs langfuse-web\``,
    );
    process.exitCode = 1;
    return;
  }
  console.log(
    "Langfuse started: http://localhost:3000 (admin@yukino.local / yukino123)",
  );
  console.log("Keys are headless-provisioned; put them in server/.env:");
  console.log("  LANGFUSE_PUBLIC_KEY=pk-lf-yukino-ecomm-agent-local");
  console.log("  LANGFUSE_SECRET_KEY=sk-lf-yukino-ecomm-agent-local");
  console.log("  LANGFUSE_BASE_URL=http://localhost:3000");
}

function langfuseDown(): void {
  const result = spawnSync(
    "docker",
    ["compose", "-p", LANGFUSE_PROJECT, "-f", LANGFUSE_COMPOSE, "down"],
    { cwd: ROOT, stdio: "inherit" },
  );
  if (result.error || result.status !== 0) {
    console.error("docker compose down failed");
    process.exitCode = 1;
    return;
  }
  console.log("Langfuse stopped");
}

const COMMANDS: Record<string, Command> = {
  help: {
    description: "Show this help",
    run: () => {
      printHelp();
    },
  },
  dev: {
    description: "Start MCP servers and the API",
    run: async () => {
      await mcpUp();
      if (process.exitCode) {
        return;
      }
      runForeground(["pnpm", "dev"]);
    },
  },
  "dev-down": {
    description: "Stop background development services",
    run: () => {
      void COMMANDS["mcp-down"].run([]);
    },
  },
  "mcp-up": {
    description: "Start both MCP servers",
    run: mcpUp,
  },
  "mcp-down": {
    description: "Stop both MCP servers",
    run: () => {
      daemonDown("mcp-logistics");
      daemonDown("mcp-aftersales");
    },
  },
  "mcp-logistics": task("Run the logistics MCP server in the foreground", [
    ...NODE,
    "src/mcp-servers/logistics.ts",
  ]),
  "mcp-aftersales": task("Run the after-sales MCP server in the foreground", [
    ...NODE,
    "src/mcp-servers/aftersales.ts",
  ]),
  "kb-build": task("Build the knowledge base from data/kb/ materials", [
    ...NODE,
    "scripts/kb-build.ts",
  ]),
  "kb-vectorize": task("Embed pending chunks into the vector store", [
    ...NODE,
    "scripts/kb-vectorize.ts",
  ]),
  "kb-mine": task("Mine QA knowledge from historical conversations", [
    ...NODE,
    "scripts/kb-mine.ts",
  ]),
  "kb-reset": task(
    "Reset KB and vectors, preserving approved answers as pending",
    [...NODE, "scripts/kb-reset.ts"],
  ),
  "kb-preview": task(
    "Preview the material list and chunking (writes nothing)",
    [...NODE, "scripts/kb-preview.ts"],
  ),
  "kb-repatch": task(
    "Stage changed and missing Markdown chunks for re-embedding",
    [...NODE, "scripts/kb-repatch.ts"],
  ),
  "milvus-up": {
    description: "Start Milvus Standalone (systemd service or docker compose)",
    run: milvusUp,
  },
  "milvus-down": {
    description: "Stop Milvus Standalone (systemd service or docker compose)",
    run: milvusDown,
  },
  "langfuse-up": {
    description:
      "Start the Langfuse observability stack (docker compose, deploy/langfuse)",
    run: langfuseUp,
  },
  "langfuse-down": {
    description: "Stop the Langfuse observability stack (volumes are kept)",
    run: langfuseDown,
  },
  "seed-conv": task("Seed historical conversations into the DB", [
    ...NODE,
    "scripts/seed-conv.ts",
  ]),
  flywheel: task("Run the data flywheel pass", [
    ...NODE,
    "scripts/flywheel.ts",
  ]),
  "eval-rag": task(
    "RAG evaluation (extra args pass through, e.g. --skip-gen)",
    [...NODE, "scripts/eval-rag.ts"],
  ),
  "eval-flywheel": taskWithDefault(
    "Evaluation pipeline (records one trend round)",
    [...NODE, "scripts/eval-flywheel.ts"],
    "--triggered-by",
    "manual",
  ),
  "eval-retrieval": task("Retrieval-only evaluation", [
    ...NODE,
    "scripts/eval-retrieval.ts",
  ]),
  "eval-judge": task("Judge-only evaluation", [
    ...NODE,
    "scripts/eval-judge.ts",
  ]),
  "calibrate-confidence": task("Confidence threshold calibration", [
    ...NODE,
    "scripts/calibrate-confidence.ts",
  ]),
  "cost-report": taskWithDefault(
    "Cost ledger by intent",
    [...NODE, "scripts/cost-report.ts"],
    "--days",
    "7",
  ),
  "eval-extract": task("Extraction labeled-sample evaluation (/api/extract)", [
    ...NODE,
    "scripts/eval-extract.ts",
  ]),
  "eval-workflow": task("Workflow end-to-end acceptance evaluation", [
    ...NODE,
    "scripts/eval-workflow.ts",
  ]),
  "eval-intent": task("Intent end-to-end acceptance evaluation", [
    ...NODE,
    "scripts/eval-intent.ts",
  ]),
  "eval-intent2": task("Intent classifier labeled-sample evaluation", [
    ...NODE,
    "scripts/eval-intent2.ts",
  ]),
  "eval-context": task("Context summary-prompt labeled-sample validation", [
    ...NODE,
    "scripts/eval-context.ts",
  ]),
  "eval-mcp": task(
    "MCP acceptance end-to-end evaluation (ticket + logistics)",
    [...NODE, "scripts/eval-mcp.ts"],
  ),
  "eval-agent": task("Tool-selection labeled-sample evaluation", [
    ...NODE,
    "scripts/eval-agent.ts",
  ]),
  "eval-mining": task("Knowledge mining labeled-sample evaluation", [
    ...NODE,
    "scripts/eval-mining.ts",
  ]),
  "eval-coref": task("Coreference resolution labeled evaluation", [
    ...NODE,
    "scripts/eval-coref.ts",
  ]),
  "eval-expand": task("Query expansion labeled evaluation", [
    ...NODE,
    "scripts/eval-expand.ts",
  ]),
  "eval-check": task(
    "Rag eval-set self-check (ground truth hit + key clauses)",
    [...NODE, "scripts/validate-eval-rag.ts"],
  ),
  "flywheel-samples": task(
    "Flywheel normalization/dedup labeled-sample validation (pass rate >= 80%)",
    [...NODE, "scripts/validate-flywheel-samples.ts"],
  ),
  "bare-agent-loop": task(
    "Hand-rolled minimal agent loop (demystifier; extra args pass through)",
    [...NODE, "scripts/bare-agent-loop.ts"],
  ),
  "smoke-embed": task("Embedding upstream smoke", [
    ...NODE,
    "scripts/smoke-embed.ts",
  ]),
  "smoke-toolcall": task("Tool-calling upstream smoke", [
    ...NODE,
    "scripts/smoke-toolcall.ts",
  ]),
  "smoke-langgraph": task("LangGraph checkpointer smoke", [
    ...NODE,
    "scripts/smoke-langgraph.ts",
  ]),
  "smoke-interrupt": task("Interrupt/resume surface red-line smoke", [
    ...NODE,
    "scripts/smoke-interrupt.ts",
  ]),
  "smoke-milvus": task(
    "Milvus dense + BM25 + hybrid smoke (throwaway collection)",
    [...NODE, "scripts/smoke-milvus.ts"],
  ),
  "smoke-bm25": task("BM25 + hybrid retrieval smoke", [
    ...NODE,
    "scripts/smoke-bm25.ts",
  ]),
  "smoke-rerank": task("Rerank upstream smoke", [
    ...NODE,
    "scripts/smoke-rerank.ts",
  ]),
  "smoke-rag": {
    description:
      "RAG smoke: BM25/hybrid retrieval + rerank upstream (two red lines)",
    run: () => {
      runForeground([...NODE, "scripts/smoke-bm25.ts"]);
      if (process.exitCode) {
        return;
      }
      runForeground([...NODE, "scripts/smoke-rerank.ts"]);
    },
  },
};

for (const [name, service] of Object.entries(SERVICES)) {
  COMMANDS[`${name}-up`] = {
    description: `Start ${service.description}`,
    run: () => daemonUp(name, service),
  };
  COMMANDS[`${name}-down`] = {
    description: `Stop ${service.description}`,
    run: () => {
      daemonDown(name);
    },
  };
}

function printHelp(): void {
  const names = Object.keys(COMMANDS).sort();
  const width = Math.max(...names.map((name) => name.length)) + 2;
  console.log("Usage: node server/main.ts <command> [extra args]\n");
  console.log("Commands:");
  for (const name of names) {
    console.log(`  ${name.padEnd(width)}${COMMANDS[name].description}`);
  }
}

async function main(): Promise<void> {
  const name = process.argv.at(2);
  const extraArgs = process.argv.slice(3);
  if (name === undefined || name === "--help" || name === "-h") {
    printHelp();
    return;
  }
  const command: Command | undefined = COMMANDS[name];
  if (!Object.hasOwn(COMMANDS, name) || command === undefined) {
    console.error(`Unknown command: ${name}\n`);
    printHelp();
    process.exitCode = 1;
    return;
  }
  await command.run(extraArgs);
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? (error.stack ?? error.message) : String(error),
  );
  process.exitCode = 1;
});
