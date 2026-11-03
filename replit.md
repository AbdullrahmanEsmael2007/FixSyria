# FixSyria | أصلح سوريا

A bilingual civic application for reporting infrastructure issues in Syria, supporting community priorities, and tracking repairs.

## Run & operate
- Frontend workflow: `artifacts/fixsyria: web`
- Backend workflow: `artifacts/api-server: API Server`
- Full typecheck: `pnpm run typecheck`
- API codegen: `pnpm --filter @workspace/api-spec run codegen`
- Duplicate-flow integration regression: `pnpm --filter @workspace/scripts exec tsx src/verify-duplicates.ts` (requires running API; creates and cleans only its own development reports).
- Update existing matching Homs AI demo images: `pnpm --filter @workspace/scripts exec tsx src/use-landmark-demo-photos.ts`. This replaces only the four superseded reference images and preserves other photos and repair proof.
- Development schema: `pnpm --filter @workspace/db run push`
- Optional example data: `pnpm --filter @workspace/scripts run seed:fixsyria` (only seeds an empty reports table).
- Add Homs examples without changing existing reports: `pnpm --filter @workspace/scripts exec tsx src/seed-homs.ts`.
- PostgreSQL and App Storage are configured by the environment. Never commit secrets.

## Structure
- `artifacts/fixsyria/src/` — React frontend, map, translations, report and management interfaces.
- `artifacts/api-server/src/routes/` — Express report, authentication, and storage routes.
- `lib/db/src/schema/` — Drizzle reports, votes, users and sessions.
- `lib/api-spec/openapi.yaml` — API source of truth; rerun codegen after changes.
- `lib/replit-auth-web/` — browser sign-in integration.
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
- PostgreSQL Haversine proximity queries avoid requiring PostGIS for the 50-metre suggestions.
- Report mutations share a transaction-level advisory lock, so creation, contributions and merges cannot race. Creation uses a persistent submission UUID and payload fingerprint; retries return the existing canonical report.
- Merge redirects are flattened while immutable merge records retain original source/target links. Uploaded photo paths are unioned without silently truncating old evidence.
- Upload bytes go directly to App Storage; the database stores paths only.
- Landmark demo images are held in App Storage. AI scenes are generated entirely from text using recognizable Homs landmarks, with English and Arabic labels clarifying they are illustrative and not real incident evidence.
- The original OIDC integration is retained, but the public demo persona cookie also permits uploads. User-uploaded infrastructure photos are publicly viewable. Remove demo personas and enforce real staff roles before production use.
- CARTO light/dark tiles are proxied through `/api/maps/tiles/` using the server-only `CARTO_API_KEY` secret. Never expose it through Vite variables or logs. The proxy validates coordinates and bounds its tile cache.
