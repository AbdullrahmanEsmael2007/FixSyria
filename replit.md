# FixSyria | أصلح سوريا

A bilingual civic application for reporting infrastructure issues in Syria, supporting community priorities, and tracking repairs.

## Run & operate
- Frontend workflow: `artifacts/fixsyria: web`
- Backend workflow: `artifacts/api-server: API Server`
- Full typecheck: `pnpm run typecheck`
- API codegen: `pnpm --filter @workspace/api-spec run codegen`
- Development schema: `pnpm --filter @workspace/db run push`
- Optional example data: `pnpm --filter @workspace/scripts run seed:fixsyria` (only seeds an empty reports table).
- PostgreSQL and App Storage are configured by the environment. Never commit secrets.

## Structure
- `artifacts/fixsyria/src/` — React frontend, map, translations, report and management interfaces.
- `artifacts/api-server/src/routes/` — Express report, authentication, and storage routes.
- `lib/db/src/schema/` — Drizzle reports, votes, users and sessions.
- `lib/api-spec/openapi.yaml` — API source of truth; rerun codegen after changes.
- `lib/replit-auth-web/` — browser sign-in integration.
- `scripts/src/seed-fixsyria.ts` — eight bilingual, illustrative sample reports.

## Product and boundaries
- Geographic focus: Damascus, Aleppo, Homs, Latakia, Damascus University and Al-Baath University.
- English/LTR and Arabic/RTL; light/dark map modes.
- Photo upload and report creation require sign-in. Browsing and voting are public.
- **Management is intentionally a public demonstration toggle**, permitted by the original brief. It is not role-based security. Protect management API routes with server-enforced staff roles before real municipal use.
- Each browser has one upvote per report; authenticated voters use their account identity. Anonymous browser voting is not Sybil-resistant.
- Open reports within 20 meters trigger duplicate confirmation; choosing the same issue adds a vote and photo, not another ticket.
- Sample photos are generated illustrations, not real incident evidence.

## Architecture decisions
- PostgreSQL Haversine proximity queries avoid requiring PostGIS for the 20-meter rule.
- Report creation serializes duplicate check and insert with a transaction-level advisory lock.
- Upload bytes go directly to App Storage; the database stores paths only.
- OIDC sign-in protects upload URL issuance; user-uploaded infrastructure photos are publicly viewable.
- CARTO light/dark tiles are proxied through `/api/maps/tiles/` using the server-only `CARTO_API_KEY` secret. Never expose it through Vite variables or logs. The proxy validates coordinates and bounds its tile cache.
