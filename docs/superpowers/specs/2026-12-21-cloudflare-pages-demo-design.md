# FixSyria hosted demo on Cloudflare Pages — design

Date: 2026-12-21
Status: approved by the owner in conversation
Branch: `cloudflare-pages-poc` (the main branch stays the original full app)

## Intent and why

The owner wants a public, shareable demo of FixSyria hosted on Cloudflare Pages
with no server at all: no database, no login, no accounts. The full app on `main`
must stay untouched. The hosted demo must feel like the real product: a populated
map of bilingual issue reports across Syrian cities, and the Map/Manage demo
toggle — which a previous proof-of-concept wrongly deleted — restored.

The owner's words: "Github Copilot made a mess, the map/manage is a demo toggle,
I do not know why he removed it, add it back. Do all your steps."

## Goals

- Static site buildable and deployable on Cloudflare Pages from this branch.
- No API calls at runtime: no `/api/**` requests, no database, no auth.
- Map/Manage demo toggle restored; Manage works against browser-local data.
- ~18 mock reports seeded from the existing committed sample data, including
  their illustrative photos (`/images/sample-*.jpg`), Arabic text, varied
  statuses, urgency flags and realistic demo support counts.
- Visitors can create reports with photos, upvote, and (in Manage) update
  statuses by buttons and drag, attach repair proof photos, delete reports and
  merge duplicates — all persisted only in their own browser.
- Clear bilingual labels that this is a demo and that changes stay in the
  visitor's browser.

## Non-goals

- No shared state between visitors; no server component of any kind.
- No real authentication, roles or Sybil resistance.
- No early-access landing page, no admin analytics beyond what exists.
- Not a security-hardened system; the demo management toggle is intentional.

## Anti-goals

- Any runtime dependency on the Express API or Postgres.
- The hosted demo drifting back into the original app's `main` branch.
- Mock reports that look empty (no photos, no Arabic, no history) — that was
  the main complaint about the proof-of-concept.

## Constraints

- Cloudflare Pages builds from the repo root: install with pinned pnpm 10.34.10
  (`packageManager` field), `pnpm run build` runs typecheck + `vite build`,
  output directory `artifacts/fixsyria/dist/public`, SPA fallback via
  `public/_redirects` (all present on this branch already).
- `localStorage` quota is ~5 MB per site; visitor photos must be downscaled
  and capped, and every write must handle quota failure gracefully.
- OpenStreetMap tiles are loaded directly (already wired); attribution kept.
- Report and MergedReport shapes come from the generated API client
  (`lib/api-client-react`); treat them as read-only types. Local extras live
  in an intersection type (`StoredReport = Report & { mergedIntoId?: number }`).
- The original app's invariant `upvotes === recordedUpvotes + demoUpvotes`
  must hold for every stored report so existing UI numbers stay consistent.

## Approaches considered

1. **Continue on `cloudflare-pages-poc` in the same repo (chosen).** The
   static foundation (no-API hooks, OSM tiles, redirect file, pinned pnpm,
   README) already exists and typechecks; we restore what was over-deleted.
   Cloudflare Pages builds a specific branch, so `main` remains the original
   app untouched. Trades: the repo carries a diverged demo branch.
2. **Separate repository cloned from the branch.** Cleaner CI settings per
   site, but duplicates maintenance (two places for every frontend fix) and
   gains nothing Cloudflare needs. Rejected.
3. **Rework `main` to detect "serverless mode".** Keeps one branch but adds
   dual-mode complexity to the real app and risks the original demo; the
   owner explicitly wants the original kept. Rejected.

## Decisions (owner's)

- Host target: Cloudflare Pages.
- No database, no login, no accounts in the hosted demo.
- Original app (`main`) must remain intact.
- Map/Manage demo toggle must be part of the hosted demo ("add it back").
- Multiple mock reports must be added via code (seed data in the repo).

## Design

### Data layer (`src/lib/local-reports.ts`, storage key bumped to `v2`)

- Seed source: `demo-reports.json` rebuilt from the 8 samples in
  `scripts/src/seed-fixsyria.ts` plus the 10 Homs samples in
  `scripts/src/homs-samples.ts` — bilingual titles, descriptions, locations,
  categories, cities, coordinates, statuses, urgency, demo upvote counts,
  `ageHours` for a believable timeline (newest ≈ 6 h … oldest ≈ 30 d), and
  photo references (`/images/sample-road.jpg` etc.; resolved items keep
  `repairPhotos`). One Damascus duplicate pair sits within 50 m of the other
  (same category) so the duplicate-suggestion flow is demonstrable.
- All reports (including archived merge sources) live in one array under the
  v2 key. List/duplicate queries exclude `mergedIntoId != null`.
- `getLocalReport(id)` resolves archived ids to the canonical target and
  sets `redirectedFromId`.
- New operations (all synchronous over the store, all firing the existing
  subscribe/notify + cross-tab `storage` sync):
  - `updateLocalReport(id, patch)` — status and/or repairPhotos; bumps
    `updatedAt`; blocks resolving without proof? No — the UI already blocks
    that; the store accepts whatever the UI sends (demo parity with API).
  - `deleteLocalReport(id)` — refuses with an explanatory error when the
    report has `mergedReports` history or is itself archived (provenance
    rule carried over from the original app).
  - `mergeLocalReports(sourceId, targetId, expectedUpdatedAts)` — mirrors the
    original semantics: archive source (`mergedIntoId`), append a snapshot to
    target's `mergedReports`, union photos/repairPhotos, dedupe recorded
    support for this single browser (`voted = source.voted || target.voted`,
    `recordedUpvotes = voted ? 1 : 0` — seeded reports start at 0 recorded),
    sum `demoUpvotes`, recompute `upvotes = recorded + demo`, keep target
    status. Throws a conflict error when an `updatedAt` guard no longer
    matches (two-tab races), which the existing merge conflict UI handles.
  - `upvoteLocalReport(id, photos?)` — when photos are given (duplicate
    "same issue" flow), union them onto the report as evidence; still one
    vote per browser.
- Every `localStorage.setItem` is wrapped: on `QuotaExceededError` throw a
  friendly error ("Storage is full — remove some photos and retry") surfaced
  through the existing toasts.

### Photos in a serverless demo

- `usePhotoUpload` no longer throws: validate type (jpeg/png/webp) and input
  size (≤10 MB as today), then downscale to max 1280 px long edge, re-encode
  JPEG at quality ≈ 0.78 via canvas, and return the resulting `data:` URL.
  Typical result ≈ 100–250 KB per photo.
- Report creation restores the photo stage: PhotoPicker returns to step 1 of
  the report modal, ≥1 photo and location required (original flow parity),
  max 5 photos per report.
- Manage panel's repair-proof picker works the same way; `proofDraft`
  sessionStorage validation accepts `data:` URLs, `/images/` paths and
  previously stored values (drop the `/api/storage` regex).

### Map/Manage restore

- `App.tsx`: add `/admin` route back → existing `pages/admin.tsx`; `/` still
  opens the map (no landing page, no early-access page).
- `top-bar.tsx`: restore the Map/Manage pill and the location→adminMode sync.
- `admin.tsx`: swap the API data layer for local functions —
  `useLocalReportList` for the board, local update/delete/merge in
  `useReportUpdate`, `DeleteConfirm` and `MergeControl`; remove the
  react-query cache syncing and the server-refresh path (single browser is
  the server; the two-tab `storage` event covers concurrent edits).
  Drag-and-drop board, status tabs, minimap, counts, city filter stay as-is.
- `report-merging.tsx`: `MergeControl` uses the local list + `mergeLocalReports`;
  conflict path maps the local conflict error to the existing 409 UI branch.
- Demo notice strip (`demoNote`) and sidebar note (`localDemoNote`) get one
  appended clause in both languages making clear changes are saved only in
  this browser.

### What stays from the POC

- Direct OSM tiles with browser-side dark tint, `_redirects`, pinned pnpm,
  dev script serving only the web app, README (updated for Manage), AGENTS.md
  wording updated where it says admin is not exposed.
- Admin persona (`useAuth`) always "signed in" as the demo persona; the
  sign-in card path can no longer appear.

## Verification

- `corepack pnpm run typecheck` and `corepack pnpm run build` green.
- Local browser pass: `/` map shows 18 seeded reports with photos and Arabic;
  create a report with a photo; upvote once (second vote rejected); Manage
  toggle opens the board; drag a card between columns; attach repair proof and
  resolve; merge the duplicate pair; old source link resolves to the target;
  delete guard on merged target; reload persists; second tab syncs; clearing
  site data reseeds.
- DevTools Network: zero requests to `/api/**`.

## Deployment (hand-off to owner)

Cloudflare Pages → connect GitHub repo → build `cloudflare-pages-poc`:
root `/`, build `pnpm run build` (set `PNPM_VERSION=10.34.10` if the image
ignores the pin), output `artifacts/fixsyria/dist/public`. The final dashboard
steps need the owner's Cloudflare account; we provide click-by-click settings.

## Left to the builder

- Exact `ageHours` values, duplicate-pair placement and any light copy edits
  to keep notes truthful.
- Internal shape of the stored array (archive in the same array vs separate
  key) as long as list/merge/delete rules hold.
- Small helper naming and file layout within `src/lib`/`src/hooks`.
