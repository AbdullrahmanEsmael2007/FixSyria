# FixSyria | أصلح سوريا

**Make the street visible. Follow the repair.**

A bilingual civic application for reporting infrastructure problems in Syria — a broken streetlight, a pothole, a cracked wall, a leaking pipe — letting neighbors back the issues that matter most, and tracking each one from report to repair.

This is a **demonstration project**. The data is sample data, the photos are generated illustrations rather than incident evidence, and the "management" view is a public demo switch, not real access control. Everything else — the map, the duplicate detection, the merge model, the API — is real working code.

<!-- Screenshots below were captured from the local demo running the seeded sample reports. -->

## See it

Try the hosted application at [fixsyria.abdullrahman4it.workers.dev](https://fixsyria.abdullrahman4it.workers.dev/), or [run it locally](#run-it-locally).

The map, with proximity-based issue markers and a filterable, upvotable report list:

![Map view showing issue markers over Damascus and a sidebar of reports with statuses and upvote counts](docs-assets/map.webp)

The same view in Arabic, mirrored for right-to-left reading:

![Arabic right-to-left layout of the map view, with the sidebar on the right and Arabic report titles](docs-assets/map-arabic.webp)

The management repair queue, where reports move across the four lifecycle columns:

![Repair queue board with Pending Review, Scheduled, In Progress and Resolved columns of draggable report cards](docs-assets/admin.webp)

The landing page:

![Landing page with the project tagline, a waitlist signup form and an illustrated map preview](docs-assets/landing.webp)

## What it does

- **Report an issue** on a map, with photos, category and location.
- **Upvote** to raise a neighborhood's priorities. One vote per report per browser; signed-in demos vote as themselves.
- **Catch duplicates before they happen.** New reports within 50 m of an open one surface the likely matches, same category first, and the resident explicitly says "same issue" or "different issue".
- **Merge duplicates as an admin**, keeping full provenance. Originals are archived, old links still resolve to the merged report, and photos, descriptions and repair proof from every source stay readable.
- **Follow the fix** through its lifecycle: pending → scheduled → in progress → resolved.
- **English and Arabic, left-to-right and right-to-left**, with light and dark map styles.
- **Scoped to real places:** Damascus, Aleppo, Homs, Latakia, Damascus University and Al-Baath University.

## Run it locally

No database server, no API keys, no configuration required. The app boots an embedded PostgreSQL, stores uploads on disk and serves OpenStreetMap tiles out of the box.

**Prerequisites:** Node.js 20.19+ or 22.12+ (the version Vite requires) and pnpm. The install script refuses to run under npm or yarn, so use pnpm via corepack.

```bash
corepack pnpm install
corepack pnpm run dev
```

That starts two processes:

| Service | URL |
| --- | --- |
| Web app | http://localhost:5173 |
| API | http://localhost:3001 |

Then open:

| Route | What it is |
| --- | --- |
| `/` | Landing page |
| `/map` | Report and browse issues on the map |
| `/admin` | Management view — update and delete reports, merge duplicates |
| `/early-access` | Waitlist signup |

### Optional

```bash
# Seed illustrative sample reports
corepack pnpm --filter @workspace/scripts run seed:fixsyria

# Add Homs examples without touching existing reports
corepack pnpm --filter @workspace/scripts exec tsx src/seed-homs.ts

# Typecheck / production build
corepack pnpm run typecheck
corepack pnpm run build
```

**Use an external Postgres instead of the embedded one:** set `DATABASE_URL`. Without it, data lives under `.local/pglite` and the migrations in `lib/db/drizzle/` are applied automatically on boot. After editing `lib/db/src/schema/`, regenerate migrations with `corepack pnpm --filter @workspace/db run generate`.

**Switch basemap provider:** set `CARTO_API_KEY` to use CARTO Positron/Dark Matter. Without it the tile proxy serves OpenStreetMap and tints it in the browser for dark mode.

**Regenerate the typed API client** after changing `lib/api-spec/openapi.yaml`:

```bash
corepack pnpm --filter @workspace/api-spec run codegen
```

## How it's built

React 19 · TypeScript · Vite 7 · Tailwind 4 · Radix UI · Leaflet · TanStack Query · Zod · Express 5 · Drizzle ORM · PostgreSQL · pnpm workspaces

```
artifacts/fixsyria/    React front end: map, report flow, admin view, translations
artifacts/api-server/  Express routes for reports, merges, auth, uploads, tiles
lib/db/                Drizzle schema and migrations (reports, votes, signups)
lib/api-spec/          OpenAPI contract + generated typed client
scripts/               seed and verification scripts
```

`lib/api-spec/openapi.yaml` is the source of truth for the API; the front end consumes generated types rather than hand-written fetch calls.

### Problems worth a second look

**Proximity without PostGIS.** Duplicate suggestions need a radius query, which normally drags in a heavy spatial extension. Instead the query computes Haversine distance directly in PostgreSQL, so the same SQL runs unchanged against real Postgres and against the embedded PGlite used for local development.

**Duplicate submissions, for real.** Network retries and impatient double-clicks produce duplicate rows. Every report mutation takes a transaction-level advisory lock, and creation carries a persistent submission UUID plus a payload fingerprint — a retry gets back the report that already exists rather than creating a second one.

**Merging that doesn't destroy evidence.** Duplicates are useful to merge but dangerous to delete, because old links and audit trails break. Merged originals are archived rather than removed, redirect chains are flattened so resolution stays cheap, uploaded photo paths are unioned without truncating older evidence, and merged records are deliberately not deletable through the demo UI or API. Recorded browser support is deduplicated on merge, while seeded demo counts stay separate and labeled as demo numbers, not people.

**Basemap credentials never reach the browser.** Tiles go through a proxy at `/api/maps/tiles/:style/:z/:x/:y`. The proxy validates tile coordinates, rate-limits per IP, bounds its cache, and appends the API key server-side. The upstream URL carries the credential, so it is never returned to the client or written to logs.

**Zero-config local development.** An embedded Postgres, disk-backed uploads and keyless OSM tiles mean a fresh clone runs with one command — no docker-compose file to maintain and no secrets to obtain before seeing the app.

## Known limits, stated plainly

- **Authentication is demo-only.** A persona cookie permits uploads and the Manage switch swaps between a simulated resident and a simulated admin. This is a deliberate demonstration toggle from the original brief, **not** role-based security. Real municipal use needs server-enforced staff roles first.
- **Anonymous voting is not Sybil-resistant.** One vote per browser is a UX rule, not an anti-fraud measure.
- **Photos are illustrations.** Sample reports, including the Homs landmark scenes, were generated from text prompts. They are labeled as illustrative and are not evidence of real incidents.
- **Some demo images are missing locally.** The four Homs AI-generated photos referenced by `artifacts/fixsyria/src/lib/landmark-photos.json` were never committed, so those reports render a labeled "No photo" placeholder instead of a broken image.

## License

MIT — see [LICENSE](LICENSE).
