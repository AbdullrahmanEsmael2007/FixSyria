import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function run(args, cwd, env = {}) {
  const result = spawnSync(process.execPath, args, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, ...env },
  });
  if (result.error) {
    console.error(`[build] Failed to run ${args.join(" ")}: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

run([path.join(repoRoot, "scripts", "typecheck.mjs")], repoRoot);

const webDir = path.join(repoRoot, "artifacts", "fixsyria");
console.log("[build] web: vite build");
run(
  [
    path.join(webDir, "node_modules", "vite", "bin", "vite.js"),
    "build",
    "--config",
    "vite.config.ts",
  ],
  webDir,
  {
    PORT: process.env.PORT ?? "5173",
    BASE_PATH: process.env.BASE_PATH ?? "/",
  },
);

console.log("[build] done");
