import { Router, type IRouter } from "express";
import { GetMapTileParams } from "@workspace/api-zod";

const router: IRouter = Router();
const TTL = 60 * 60 * 1000;
const MAX_BYTES = 20 * 1024 * 1024;
const tiles = new Map<string, { bytes: Buffer; expires: number }>();
let cacheBytes = 0;
const limits = new Map<string, { count: number; until: number }>();

// CARTO basemaps now require an API key, so the keyless default is OpenStreetMap
// raster tiles, which are served unauthenticated but need an identifying user agent.
const OSM_USER_AGENT = "FixSyria/1.0 (local demo basemap proxy)";
const CARTO_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attribution/">CARTO</a>';
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const cartoApiKey = () => process.env.CARTO_API_KEY?.trim() || "";

router.get("/maps/config", (_req, res) => {
  const usingCarto = cartoApiKey().length > 0;
  res.json({
    provider: usingCarto ? "carto" : "osm",
    attribution: usingCarto ? CARTO_ATTRIBUTION : OSM_ATTRIBUTION,
    // OSM has no dark variant, so dark mode tints the light tiles in the browser.
    tintedDark: !usingCarto,
  });
});

router.get("/maps/tiles/:style/:z/:x/:y", async (req, res) => {
  const parsed = GetMapTileParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid map tile" }); return;
  }
  const { style, z, x, y } = parsed.data;
  if (x >= 2 ** z || y >= 2 ** z) {
    res.status(400).json({ error: "Invalid map tile coordinates" }); return;
  }
  // Without CARTO_API_KEY we fall back to OpenStreetMap tiles, which need no credential.
  const key = cartoApiKey();
  const usingCarto = key.length > 0;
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

  const cacheKey = usingCarto ? `${style}/${z}/${x}/${y}` : `osm/${z}/${x}/${y}`;
  const cached = tiles.get(cacheKey);
  if (cached && cached.expires > now) {
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.type("png").send(cached.bytes); return;
  }
  try {
    // Never return or log the upstream URL: it carries the credential when a key is set.
    const upstream = usingCarto
      ? new URL(`https://basemaps.cartocdn.com/${style}/${z}/${x}/${y}.png`)
      : new URL(`https://tile.openstreetmap.org/${z}/${x}/${y}.png`);
    if (usingCarto) {
      upstream.searchParams.set("key", key);
    }
    const referer = req.get("referer");
    const response = await fetch(upstream, {
      headers: usingCarto
        ? referer ? {Referer: referer} : {}
        : {"User-Agent": OSM_USER_AGENT, ...(referer ? {Referer: referer} : {})},
      redirect: "error",
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) {
      req.log.warn({providerStatus: response.status, provider: usingCarto ? "carto" : "osm"}, "basemap tile request rejected");
      res.status(502).json({error: usingCarto
        ? "CARTO could not load this map tile. Check the key and allowed websites."
        : "OpenStreetMap could not load this map tile."}); return;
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
    req.log.warn({provider: usingCarto ? "carto" : "osm"}, "basemap tile provider unavailable");
    res.status(502).json({error: "Map tiles are temporarily unavailable. Please try again."});
  }
});

export default router;
