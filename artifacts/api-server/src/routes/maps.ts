import { Router, type IRouter } from "express";
import { GetMapTileParams } from "@workspace/api-zod";

const router: IRouter = Router();
const TTL = 60 * 60 * 1000;
const MAX_BYTES = 20 * 1024 * 1024;
const tiles = new Map<string, { bytes: Buffer; expires: number }>();
let cacheBytes = 0;
const limits = new Map<string, { count: number; until: number }>();

router.get("/maps/tiles/:style/:z/:x/:y", async (req, res) => {
  const parsed = GetMapTileParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid map tile" }); return;
  }
  const { style, z, x, y } = parsed.data;
  if (x >= 2 ** z || y >= 2 ** z) {
    res.status(400).json({ error: "Invalid map tile coordinates" }); return;
  }
  const key = process.env.CARTO_API_KEY;
  if (!key) {
    res.status(503).json({ error: "CARTO map service is not configured" }); return;
  }
  const now = Date.now();
  const ip = req.ip || "unknown";
  for (const [ipKey, entry] of limits) {
    if (entry.until <= now) limits.delete(ipKey);
  }
  const rate = limits.get(ip) || {count: 0, until: now + 60_000};
  rate.count++;
  limits.set(ip, rate);
  if (rate.count > 600) {
    res.setHeader("Retry-After", "60");
    res.status(429).json({error: "Too many map requests. Please wait a moment."}); return;
  }

  const cacheKey = `${style}/${z}/${x}/${y}`;
  const cached = tiles.get(cacheKey);
  if (cached && cached.expires > now) {
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.type("png").send(cached.bytes); return;
  }
  try {
    // Never return or log this credential-bearing upstream URL.
    const upstream = new URL(`https://basemaps.cartocdn.com/${cacheKey}.png`);
    upstream.searchParams.set("key", key);
    const referer = req.get("referer");
    const response = await fetch(upstream, {
      headers: referer ? {Referer: referer} : {},
      redirect: "error",
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok || !response.headers.get("content-type")?.includes("image/png")) {
      req.log.warn({providerStatus: response.status}, "CARTO tile request rejected");
      res.status(502).json({error: "CARTO could not load this map tile. Check the key and allowed websites."}); return;
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > 1024 * 1024) {
      res.status(502).json({error: "Map provider returned an oversized tile"}); return;
    }
    // A bounded memory cache reduces repeated provider requests and quota use.
    const replaced = tiles.get(cacheKey);
    if (replaced) {cacheBytes -= replaced.bytes.length; tiles.delete(cacheKey);}
    while (tiles.size && (cacheBytes + bytes.length > MAX_BYTES || tiles.size >= 256)) {
      const oldest = tiles.keys().next().value!;
      cacheBytes -= tiles.get(oldest)!.bytes.length;
      tiles.delete(oldest);
    }
    tiles.set(cacheKey, {bytes, expires: now + TTL});
    cacheBytes += bytes.length;
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.type("png").send(bytes);
  } catch {
    // Fetch errors can contain URLs, so deliberately do not log the error object.
    req.log.warn("CARTO tile provider unavailable");
    res.status(502).json({error: "Map tiles are temporarily unavailable. Please try again."});
  }
});

export default router;
