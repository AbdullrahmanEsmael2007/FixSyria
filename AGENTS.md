# FixSyria | أصلح سوريا

A bilingual civic application for reporting infrastructure issues in Syria, supporting community priorities, and tracking repairs.

## Run & operate
- Install dependencies: `corepack pnpm install` (use `corepack pnpm` — plain `pnpm` may not be on PATH; nested pnpm calls inside lifecycle scripts fail, so root scripts are plain Node).
- Start the app locally: `corepack pnpm run dev` — starts the API on http://localhost:3001 and the web app on http://localhost:5173. The landing page is `/`, the map is `/map`, and the admin interface is `/admin`.
- Database: without `DATABASE_URL`, an embedded Postgres (PGlite) is used with data under `.local/pglite`, and the committed migrations in `lib/db/drizzle/` are applied automatically on boot. Set `DATABASE_URL` to use an external Postgres, managed with `corepack pnpm --filter @workspace/db run push`. After editing `lib/db/src/schema/`, regenerate migrations with `corepack pnpm --filter @workspace/db run generate`.
- Uploads are stored on local disk under `.local/storage`.
- Basemaps need no configuration: without `CARTO_API_KEY` the tile proxy serves OpenStreetMap raster tiles, and dark mode tints them in the browser. Set `CARTO_API_KEY` to switch to CARTO Positron/Dark Matter (CARTO now answers keyless requests with "API KEY REQUIRED" watermark tiles, so the old keyless CARTO URLs are not usable). `GET /api/maps/config` reports the active provider, its required attribution and whether dark tiles are tinted.
- Full typecheck: `corepack pnpm run typecheck`. Production build: `corepack pnpm run build`.
- API codegen: `corepack pnpm --filter @workspace/api-spec run codegen`
- Duplicate-flow integration regression: `corepack pnpm --filter @workspace/scripts exec tsx src/verify-duplicates.ts` (requires a running API **and** `DATABASE_URL`, because it writes rows directly while the API writes over HTTP and embedded PGlite is single-process; without `DATABASE_URL` it exits with an explanation. Creates and cleans only its own development reports).
- Homs AI landmark demo images are NOT available locally: the four `/api/storage/objects/uploads/<uuid>` files referenced by `artifacts/fixsyria/src/lib/landmark-photos.json` lived in Replit App Storage and their source JPEGs (`generated-artifacts/city-samples/`) were never committed, so `scripts/src/use-landmark-demo-photos.ts` (which needs `REPLIT_DEV_DOMAIN`) cannot restore them. Those reports render the labelled "No photo" placeholder instead. To restore one, put any image at `.local/storage/uploads/<uuid>.png` (or `.jpg`/`.webp`) - extension-less object paths resolve by trying image extensions - and keep the labels that mark demo scenes as illustrative, not incident evidence.
- Optional example data: `corepack pnpm --filter @workspace/scripts run seed:fixsyria` (only seeds an empty reports table).
- Add Homs examples without changing existing reports: `corepack pnpm --filter @workspace/scripts exec tsx src/seed-homs.ts`.
- Never commit secrets.

## Structure
- `artifacts/fixsyria/src/` — React frontend, map, translations, report and management interfaces.
- `artifacts/api-server/src/routes/` — Express report, authentication, and storage routes.
- `lib/db/src/schema/` — Drizzle reports, votes and early-access signups.
- `lib/api-spec/openapi.yaml` — API source of truth; rerun codegen after changes.
- `scripts/src/seed-fixsyria.ts` — bilingual illustrative reports, including a Homs collection.

## Product and boundaries
- Geographic focus: Damascus, Aleppo, Homs, Latakia, Damascus University and Al-Baath University.
- English/LTR and Arabic/RTL; light/dark map modes.
- This project is a demo: Map/Manage is the single view switch, automatically selecting the matching simulated user/admin persona without external login. Both can upload and report. Manage can update/delete reports. These are not secure roles; do not add another role toggle.
- Potential issue reports cover hazards before failure, such as cracking walls and weakened utility poles. Homs examples are illustrative, not verified hazards.
- **Management is intentionally a public demonstration toggle**, permitted by the original brief. It is not role-based security. Protect management API routes with server-enforced staff roles before real municipal use.
- Each browser has one upvote per report; authenticated voters use their account identity. Anonymous browser voting is not Sybil-resistant.
- Open reports within 50 metres trigger duplicate suggestions, with same-category matches first. Residents explicitly choose the same issue (attach all photos; one support vote per browser) or a different issue.
- Management can merge duplicate reports after reviewing both reports and the retained target status. Original reports stay archived, original links resolve to the target, and source descriptions/locations/photos/repair proof remain accessible. Merged records cannot be deleted through the public demo UI/API because that would break provenance and old links.
- Recorded browser support is deduplicated during merging. Seeded illustrative support is carried separately and labeled as demo counts, not verified people.
- Sample photos are generated illustrations, not real incident evidence.

## Architecture decisions
- PostgreSQL Haversine proximity queries avoid requiring PostGIS for the 50-metre suggestions. The embedded PGlite database speaks full PostgreSQL, so the same queries work with or without `DATABASE_URL`.
- Report mutations share a transaction-level advisory lock, so creation, contributions and merges cannot race. Creation uses a persistent submission UUID and payload fingerprint; retries return the existing canonical report.
- Merge redirects are flattened while immutable merge records retain original source/target links. Uploaded photo paths are unioned without silently truncating old evidence.
- Upload bytes go directly to local disk storage under `.local/storage`; the database stores paths only.
- The four Homs AI landmark scenes were generated entirely from text using recognizable landmarks, with English and Arabic labels clarifying they are illustrative and not real incident evidence; only the generated files were lost, so the `landmarkPhoto` labels and notes still describe records whose image is missing. `Photo` degrades to the existing "No photo" placeholder when an object 404s rather than showing a broken image.
- Authentication is demo-persona-only: a demo persona cookie permits uploads, and the Map/Manage switch selects the simulated user/admin. The original OIDC integration was removed. User-uploaded infrastructure photos are publicly viewable. Remove demo personas and enforce real staff roles before production use.
- Basemap tiles are proxied through `/api/maps/tiles/:style/:z/:x/:y` (style is `light_all` or `dark_all`; no file extension). Without `CARTO_API_KEY` the proxy reads OpenStreetMap with an identifying User-Agent; with the key it reads CARTO and appends the key server-side. The upstream URL is never returned or logged because it carries the credential. The proxy validates coordinates, rate-limits per IP and bounds its tile cache.
