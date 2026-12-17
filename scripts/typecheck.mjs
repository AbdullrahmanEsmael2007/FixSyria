import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tscBin = path.join(repoRoot, "node_modules", "typescript", "lib", "tsc.js");

function run(args, cwd) {
  const result = spawnSync(process.execPath, args, { cwd, stdio: "inherit" });
  if (result.error) {
    console.error(`[typecheck] Failed to run ${args.join(" ")}: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

console.log("[typecheck] libs: tsc --build");
run([tscBin, "--build"], repoRoot);

const candidates = [];
const artifactsDir = path.join(repoRoot, "artifacts");
for (const entry of fs.readdirSync(artifactsDir, { withFileTypes: true })) {
  if (entry.isDirectory()) candidates.push(path.join(artifactsDir, entry.name));
}
candidates.push(path.join(repoRoot, "scripts"));

for (const dir of candidates) {
  const packageJsonPath = path.join(dir, "package.json");
  const tsconfigPath = path.join(dir, "tsconfig.json");
  if (!fs.existsSync(packageJsonPath) || !fs.existsSync(tsconfigPath)) continue;
  const pkg = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
  if (!pkg.scripts || typeof pkg.scripts.typecheck !== "string") continue;
  console.log(`[typecheck] ${pkg.name ?? path.basename(dir)}: tsc -p tsconfig.json --noEmit`);
  run([tscBin, "-p", "tsconfig.json", "--noEmit"], dir);
}

console.log("[typecheck] done");
