# FixSyria | أصلح سوريا

A bilingual civic application for reporting infrastructure issues in Syria, supporting community priorities, and tracking repairs.

## Run & operate
- Install dependencies: `corepack pnpm install` (use `corepack pnpm` — plain `pnpm` may not be on PATH; nested pnpm calls inside lifecycle scripts fail, so root scripts are plain Node).
- Start the hosting POC locally: `corepack pnpm run dev` — starts only the static web app at http://localhost:5173. The map is at `/` and `/map`; the demo management board is at `/admin`, reached with the header Map/Manage pill (no login).
- The hosting POC has no runtime API, database, accounts, or login. Seeded demo reports are loaded from `artifacts/fixsyria/src/lib/demo-reports.json`; visitor reports, photos, votes, status edits and merges are stored in that visitor's browser `localStorage` under `fixsyria:local-reports:v2` and are not shared across browsers. Uploaded photos are downscaled in the browser (≤1280 px, JPEG data URLs, ≤5 per report) and never leave the device.
- Unit tests (local store + photo codec, vitest): `corepack pnpm --filter @workspace/fixsyria run test`.
- Basemaps use OpenStreetMap raster tiles directly, with visible attribution. Follow the OpenStreetMap tile usage policy.
- Full typecheck: `corepack pnpm run typecheck`. Static production build: `corepack pnpm run build`; output is `artifacts/fixsyria/dist/public`.
- Cloudflare deployment: root `wrangler.jsonc` defines an assets-only Worker serving `artifacts/fixsyria/dist/public` with SPA fallback (validated with `wrangler deploy --dry-run`). Workers Builds settings and the Pages alternative are in README.md; the branch `cloudflare-pages-poc` must be pushed for CI to see changes, and builds need `PNPM_VERSION=10.34.10`.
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
- The hosting POC is a browser-local map-and-manage demo. Reports, photos, votes, status changes and merges created by a visitor stay in that browser's local storage; they are not sent to a server or shared with other visitors.
- The legacy API, database, and upload workspaces remain in the repository for the original backend implementation; they are not routed or started by this hosting POC. The `/admin` page is a local-data port of the legacy admin board: the Map/Manage pill is a public demonstration toggle, not role-based security.
- Potential issue reports cover hazards before failure, such as cracking walls and weakened utility poles. Homs examples are illustrative, not verified hazards.
- The legacy API includes public demonstration management endpoints; they are not exposed by the hosting POC.
- In the hosting POC, each browser profile can upvote each report once. The vote is local and is not Sybil-resistant or shared.
- Open reports within 50 metres trigger duplicate suggestions, with same-category matches first. Residents explicitly choose the same issue (attach all photos; one support vote per browser) or a different issue.
- Management can merge duplicate reports after reviewing both reports and the retained target status. Original reports stay archived, original links resolve to the target, and source descriptions/locations/photos/repair proof remain accessible. Merged records cannot be deleted through the public demo UI/API because that would break provenance and old links.
- Recorded browser support is deduplicated during merging. Seeded illustrative support is carried separately and labeled as demo counts, not verified people.
- Sample photos are generated illustrations, not real incident evidence.

## Legacy API/database decisions (not used by the hosting POC)
- PostgreSQL Haversine proximity queries avoid requiring PostGIS for the 50-metre suggestions. The embedded PGlite database speaks full PostgreSQL, so the same queries work with or without `DATABASE_URL`.
- Report mutations share a transaction-level advisory lock, so creation, contributions and merges cannot race. Creation uses a persistent submission UUID and payload fingerprint; retries return the existing canonical report.
- Merge redirects are flattened while immutable merge records retain original source/target links. Uploaded photo paths are unioned without silently truncating old evidence.
- Upload bytes go directly to local disk storage under `.local/storage`; the database stores paths only.
- The four Homs AI landmark scenes were generated entirely from text using recognizable landmarks, with English and Arabic labels clarifying they are illustrative and not real incident evidence; only the generated files were lost, so the `landmarkPhoto` labels and notes still describe records whose image is missing. `Photo` degrades to the existing "No photo" placeholder when an object 404s rather than showing a broken image.
- Authentication is demo-persona-only: a demo persona cookie permits uploads, and the Map/Manage switch selects the simulated user/admin. The original OIDC integration was removed. User-uploaded infrastructure photos are publicly viewable. Remove demo personas and enforce real staff roles before production use.
- Basemap tiles are proxied through `/api/maps/tiles/:style/:z/:x/:y` (style is `light_all` or `dark_all`; no file extension). Without `CARTO_API_KEY` the proxy reads OpenStreetMap with an identifying User-Agent; with the key it reads CARTO and appends the key server-side. The upstream URL is never returned or logged because it carries the credential. The proxy validates coordinates, rate-limits per IP and bounds its tile cache.
