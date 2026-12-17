import { exec, spawn } from "node:child_process";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const apiPort = process.env.API_PORT ?? "3001";
const webPort = process.env.WEB_PORT ?? "5173";
const basePath = process.env.BASE_PATH ?? "/";

const useColor = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;
const colors = { api: "\x1b[36m", web: "\x1b[35m" };
const reset = "\x1b[0m";

function prefixOutput(tag, child) {
  for (const [source, target] of [
    [child.stdout, process.stdout],
    [child.stderr, process.stderr],
  ]) {
    if (!source) continue;
    const rl = readline.createInterface({ input: source });
    rl.on("line", (line) => {
      const label = useColor ? `${colors[tag]}[${tag}]${reset}` : `[${tag}]`;
      target.write(`${label} ${line}\n`);
    });
  }
}

const children = [];
let shuttingDown = false;

function killTree(child) {
  return new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null || child.pid === undefined) {
      resolve();
      return;
    }
    if (process.platform === "win32") {
      exec(`taskkill /pid ${child.pid} /T /F`, () => resolve());
    } else {
      child.kill("SIGTERM");
      resolve();
    }
  });
}

function shutdown(code) {
  if (shuttingDown) return;
  shuttingDown = true;
  Promise.all(children.map((child) => killTree(child))).then(() => {
    process.exit(code);
  });
}

function start(tag, args, cwd, env) {
  const child = spawn(process.execPath, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  prefixOutput(tag, child);
  child.on("error", (error) => {
    console.error(`[dev] Failed to start ${tag}: ${error.message}`);
    shutdown(1);
  });
  child.on("exit", (code, signal) => {
    if (shuttingDown) return;
    console.log(
      `[dev] ${tag} exited${code !== null ? ` with code ${code}` : ` (${signal})`}; shutting down.`,
    );
    shutdown(code ?? 1);
  });
  children.push(child);
}

console.log(`[dev] web: http://localhost:${webPort} (landing page at /, map at /map)`);
console.log(`[dev] api: http://localhost:${apiPort}`);
console.log(
  `[dev] database: ${
    process.env.DATABASE_URL
      ? "external Postgres via DATABASE_URL"
      : "embedded PGlite under .local/pglite (migrations apply on boot)"
  }`,
);

start("api", ["--import", "tsx", "src/index.ts"], path.join(repoRoot, "artifacts", "api-server"), {
  PORT: apiPort,
  NODE_ENV: process.env.NODE_ENV ?? "development",
});

start(
  "web",
  [
    path.join(repoRoot, "artifacts", "fixsyria", "node_modules", "vite", "bin", "vite.js"),
    "--config",
    "vite.config.ts",
  ],
  path.join(repoRoot, "artifacts", "fixsyria"),
  {
    PORT: webPort,
    BASE_PATH: basePath,
    API_PORT: apiPort,
  },
);

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
