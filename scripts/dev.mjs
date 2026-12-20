import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const webDir = path.join(repoRoot, "artifacts", "fixsyria");
const port = process.env.WEB_PORT ?? "5173";

console.log(`[dev] local-only web app: http://localhost:${port}`);
const child = spawn(
  process.execPath,
  [
    path.join(webDir, "node_modules", "vite", "bin", "vite.js"),
    "--config",
    "vite.config.ts",
  ],
  {
    cwd: webDir,
    env: { ...process.env, PORT: port, BASE_PATH: process.env.BASE_PATH ?? "/" },
    stdio: "inherit",
  },
);

child.on("error", (error) => {
  console.error(`[dev] Failed to start web app: ${error.message}`);
  process.exitCode = 1;
});
child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exitCode = code ?? 1;
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
