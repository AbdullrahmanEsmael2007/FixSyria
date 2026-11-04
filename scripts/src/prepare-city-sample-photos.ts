import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, writeFile } from "node:fs/promises";
import { randomInt } from "node:crypto";
import { fileURLToPath } from "node:url";
import { citySamples } from "./city-samples";
import { logger } from "./seed-logger";

const exec = promisify(execFile);
const root = new URL("../../", import.meta.url);
const output = new URL("artifacts/fixsyria/src/lib/city-sample-photos.json", root);
type Manifest = {
  notes: string;
  reports: { key: string; photos: string[]; repairPhotos: string[] }[];
  photos: Record<string, { place: string; placeAr: string; kind: string; detailCrop?: boolean }>;
};
let manifest: Manifest = {
  notes: "Fictional AI-generated demo scenes. Detail crops are not independent submissions or additional evidence.",
  reports: [], photos: {},
};
try { manifest = JSON.parse(await readFile(output, "utf8")); }
catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
const base = process.env.REPLIT_DEV_DOMAIN;
if (!base) throw new Error("Run this preparation script in the development workspace.");
const regenerate = new Set(process.argv.slice(2));

async function upload(path: string, place: string, placeAr: string, detailCrop = false) {
  const bytes = await readFile(path);
  const request = await fetch(`https://${base}/api/storage/uploads/request-url`, {
    method: "POST", headers: { "Content-Type": "application/json", Cookie: "fs_demo_role=admin" },
    body: JSON.stringify({ name: path.split("/").pop(), size: bytes.length, contentType: "image/jpeg" }),
  });
  if (!request.ok) throw new Error(`Upload preparation failed: HTTP ${request.status}`);
  const { uploadURL, objectPath } = await request.json() as { uploadURL: string; objectPath: string };
  const put = await fetch(uploadURL, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: bytes });
  if (!put.ok) throw new Error(`Image upload failed: HTTP ${put.status}`);
  const url = `/api/storage${objectPath}`;
  manifest.photos[url] = { place, placeAr, kind: "ai", detailCrop };
  return url;
}

for (const sample of citySamples) {
  if (manifest.reports.some(r => r.key === sample.key) && !regenerate.has(sample.key)) continue;
  const source = fileURLToPath(new URL(`generated-artifacts/city-samples/${sample.key}.jpg`, root));
  const primary = source.replace(".jpg", "-primary.jpg");
  const { stdout } = await exec("magick", ["identify", "-format", "%w %h", source]);
  const [width, height] = stdout.split(" ").map(Number);
  const half = Math.floor(width / 2);
  const resolved = sample.status === "resolved";
  // The generated signal sheet repeated its pair in a second row; keep one pair.
  const panelHeight = sample.key === "damascus-crossing-signal" ? Math.floor(height / 2)
    : sample.key === "homs-recycling" ? Math.floor(height * 0.9) : height;
  const convert = async (input: string, destination: string, options: string[] = []) => {
    await exec("magick", [input, ...options, "-resize", "1100x1100>", "-strip", "-quality", "82", destination]);
  };
  await convert(source, primary, resolved ? ["-crop", `${half}x${panelHeight}+0+0`, "+repage"] : []);
  const count = randomInt(1, 4);
  const photos: string[] = [];
  for (let i = 0; i < count; i++) {
    let image = primary;
    if (i) {
      image = source.replace(".jpg", `-detail-${i}.jpg`);
      const percent = i === 1 ? "82%x82%" : "62%x62%";
      await convert(primary, image, ["-gravity", "Center", "-crop", percent, "+repage"]);
    }
    photos.push(await upload(image, `${sample.location}, ${sample.city} — illustrative demo`, `${sample.locationAr} — مشهد تجريبي توضيحي`, i > 0));
  }
  const repairPhotos: string[] = [];
  if (resolved) {
    const repair = source.replace(".jpg", "-repaired.jpg");
    await convert(source, repair, ["-crop", `${width - half}x${panelHeight}+${half}+0`, "+repage"]);
    repairPhotos.push(await upload(repair, `${sample.location} — illustrative repair`, `${sample.locationAr} — إصلاح توضيحي`));
  }
  manifest.reports = manifest.reports.filter(r => r.key !== sample.key);
  manifest.reports.push({ key: sample.key, photos, repairPhotos });
  await writeFile(output, `${JSON.stringify(manifest, null, 2)}\n`);
  logger(`Prepared ${sample.key}: ${photos.length} gallery image(s), ${repairPhotos.length} repair image(s)`);
}
