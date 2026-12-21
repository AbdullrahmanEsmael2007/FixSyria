# Serverless Cloudflare Demo (Manage Restored) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the `cloudflare-pages-poc` branch into a complete browser-only FixSyria demo — 19 seeded bilingual reports with photos, restored Map/Manage demo toggle, local photo uploads, merges — deployable to Cloudflare Pages.

**Architecture:** All state lives in one `localStorage` array behind `src/lib/local-reports.ts` (synchronous ops + subscribe/notify + cross-tab `storage` sync, already present). UI keeps its existing components; only their data layer swaps from API hooks to local functions. Photos become downscaled JPEG `data:` URLs.

**Tech Stack:** React 19 + Vite 7 + TypeScript, Tailwind 4, leaflet, framer-motion; vitest (new, node env + localStorage stub) for store logic.

**Spec:** `docs/superpowers/specs/2026-12-21-cloudflare-pages-demo-design.md`

**Worktree:** `C:\Dev\Projects\FixSyria\.worktrees\cloudflare-pages-poc` (branch `cloudflare-pages-poc`). All paths below are relative to `artifacts/fixsyria/` unless noted. Use `corepack pnpm` for every package command.

## Global Constraints

- Zero runtime requests to `/api/**`; no database, no login, no accounts.
- `main` branch untouched; all commits on `cloudflare-pages-poc`.
- Storage key `fixsyria:local-reports:v2` (v1 data is ignored, never migrated).
- Invariant for every stored report: `upvotes === (recordedUpvotes ?? 0) + (demoUpvotes ?? 0)`.
- Generated types in `lib/api-client-react` are read-only; local extras via `StoredReport = Report & { mergedIntoId?: number }`.
- Photo input: jpeg/png/webp only, ≤ 10 MB; stored: JPEG data URL, long edge ≤ 1280 px, quality 0.78; ≤ 5 photos per report.
- Every `localStorage.setItem` handles quota failure with `LocalStoreError` kind `'quota'`.
- English + Arabic for every new user-facing string; demo/local-only notes stay truthful.
- No code comments unless asked (repo rule).

## Review Focus

1. **Storage quota hit mid-save** → friendly localized error, previous data intact (Task 2 test with a throwing `setItem` stub; Task 5/6 UI surfaces it).
2. **Corrupt or legacy stored data** → v1 ignored; invalid v2 JSON raises the existing clear-and-reset error, never a white screen (Task 1/2 tests).
3. **Old link to a merged-away report** (`/map?report=<sourceId>`) → opens the canonical target with `redirectedFromId` set (Task 2 test; Task 7 browser pass).
4. **Two tabs open** → a vote/status change in one tab refreshes the other via the `storage` event (Task 2 listener test; Task 7 browser pass).
5. **Wrong photo type / oversize file** → localized rejection, no partial upload state (Task 3 tests; Task 7 browser pass).

---

### Task 1: Test harness + rich seed data

**Files:**
- Modify: `package.json` (add devDep `vitest` ^3, script `"test": "vitest run"`)
- Create: `vitest.config.ts`, `src/test-setup.ts`
- Modify: `src/lib/demo-reports.json` (rebuild), `src/lib/local-reports.ts` (v2 key, photos/repairPhotos in seed)
- Test: `src/lib/local-reports.test.ts`

**Interfaces:**
- Produces: `DemoReport` JSON entries carry `photos: string[]`, `repairPhotos: string[]`, `ageHours: number` plus all bilingual fields; `seedReports()` sets `id = index+1`, `demoUpvotes = item.upvotes`, `recordedUpvotes = 0`, `voted = false`, `createdAt = now - ageHours·h`.
- Produces: test setup installs a Map-backed `globalThis.localStorage` (getItem/setItem/removeItem/clear) and `globalThis.window = { addEventListener(){}, removeEventListener(){} }`; tests call `localStorage.clear()` in `beforeEach`.

- [ ] **Step 1:** Add vitest devDep + script; `vitest.config.ts` with `test: { environment: 'node', setupFiles: ['./src/test-setup.ts'], include: ['src/**/*.test.ts'] }`; write `src/test-setup.ts` as above. Run `corepack pnpm install` at repo root.
- [ ] **Step 2:** Write failing tests in `src/lib/local-reports.test.ts`:
  - `getReportSnapshot()` returns 19 reports; every report satisfies the upvotes invariant; every report has ≥1 photo starting `/images/`; every `resolved` report has ≥1 `repairPhotos`.
  - Exactly one same-category pair in Damascus lies within 50 m (use `findNearbyReports(33.5069, 36.2698, 'roads')` → contains the extra duplicate, not the source itself).
  - Storage uses key `fixsyria:local-reports:v2`; pre-seeded v1 junk under the old key is ignored.
  - Invalid JSON under v2 key → `getReportSnapshot()` throws /Saved FixSyria reports are invalid/.
- [ ] **Step 3:** Run `corepack pnpm --filter @workspace/fixsyria run test` → FAIL (count/key assertions).
- [ ] **Step 4:** Rebuild `demo-reports.json`: port the 8 samples from repo-root `scripts/src/seed-fixsyria.ts` and 10 from `scripts/src/homs-samples.ts` verbatim (titles/descriptions/locations EN+AR, coords, category, city, status, urgent, `upvotes` = their sample counts 128/96/74/63/52/87/41/35 and 54/68/112/83/97/66/58/71/49/38; `photos`/`repairPhotos` as in those files; drop any `/api/storage` landmark refs). Add `ageHours` spread 6…720 (newest = Al-Mazzeh pothole). Append one new entry: title "More potholes near the university turn", titleAr "حفر إضافية قرب منعطف الجامعة", description "A second cluster of potholes just past the first ones, same lane.", descriptionAr "مجموعة ثانية من الحفر بعد الأولى مباشرة، في المسرب نفسه.", category `roads`, city `Damascus`, location "Al-Mazzeh highway, university turn", locationAr "أوتوستراد المزة، منعطف الجامعة", lat 33.5071, lng 36.2700, status `pending`, upvotes 9, urgent false, ageHours 20, photos `["/images/sample-road.jpg"]`, repairPhotos `[]`. In `local-reports.ts`: bump key to v2, extend `DemoReport` type with photos/repairPhotos, seed them instead of `[]`.
- [ ] **Step 5:** Run test → PASS. Run `corepack pnpm run typecheck` at repo root → exit 0.
- [ ] **Step 6:** Commit `Add vitest harness and rebuild the demo seed from the full sample collection`.

### Task 2: Local store operations (update, delete, merge, evidence votes, redirects, quota)

**Files:**
- Modify: `src/lib/local-reports.ts`
- Test: `src/lib/local-reports.test.ts`

**Interfaces:**
- Produces (consumed by Tasks 4–6):
  - `export class LocalStoreError extends Error { kind: 'conflict' | 'quota' | 'provenance' | 'missing' }`
  - `updateLocalReport(id: number, patch: { status?: ReportStatus; repairPhotos?: string[] }): Report` — bumps `updatedAt`; unknown/archived id → `missing`.
  - `deleteLocalReport(id: number): void` — `provenance` error if `mergedReports?.length` or `mergedIntoId != null`.
  - `mergeLocalReports(sourceId: number, targetId: number, guards?: { sourceUpdatedAt?: string; targetUpdatedAt?: string }): Report` — returns canonical target; guard mismatch → `conflict`; self-merge or archived participant → `missing`.
  - `upvoteLocalReport(id: number, photos?: string[]): { report: Report; alreadyVoted: boolean }` — photos union onto `report.photos` even when already voted; vote counted once.
  - `getLocalReport(id)` resolves `mergedIntoId` chains to the target and sets `redirectedFromId`; list/nearby/summary exclude archived.
- Merge math (single-browser model): `target.voted = source.voted || target.voted`; `target.recordedUpvotes = target.voted ? 1 : 0`; `target.demoUpvotes = sum of both demoUpvotes`; `target.upvotes = recorded + demo`; photos/repairPhotos unioned; `target.mergedReports = [...(target.mergedReports ?? []), ...(source.mergedReports ?? []), snapshot(source)]` where snapshot is the `MergedReport` fields + `mergedAt = now`; `source.mergedIntoId = target.id`; target status kept.

- [ ] **Step 1:** Write failing tests: update changes status+updatedAt and preserves invariant; delete removes a plain report; delete on a merge target and on an archived source throws `provenance`; merge of two voted reports yields `recordedUpvotes 1`, summed demo counts, unioned photos, archived source excluded from `getLocalReportList`, `getLocalReport(sourceId)` returns target with `redirectedFromId === sourceId`; stale `guards` → `conflict`; upvote twice → second `alreadyVoted: true` but given photos still unioned; a `setItem` stub that throws `QuotaExceededError` → `LocalStoreError` kind `quota` and snapshot unchanged; captured `window.addEventListener('storage')` callback refreshes snapshot from storage.
- [ ] **Step 2:** Run test → FAIL (functions undefined).
- [ ] **Step 3:** Implement the operations above in `local-reports.ts`; wrap every `setItem` in the quota guard; filter archived in list/nearby/summary; resolve redirects in `getLocalReport`.
- [ ] **Step 4:** Run test → PASS; root typecheck → exit 0.
- [ ] **Step 5:** Commit `Add local update, delete, merge and evidence-vote operations`.

### Task 3: Browser photo codec + upload/vote hooks

**Files:**
- Create: `src/lib/photo-codec.ts`
- Modify: `src/hooks/use-fixsyria.ts`, `src/lib/i18n.tsx`
- Test: `src/lib/photo-codec.test.ts`

**Interfaces:**
- Produces: `UploadError` moves here (same shape: `key: TKey | null`, `unauthorized: boolean`); `use-fixsyria.ts` re-exports it so `photo-picker.tsx` imports keep working.
- Produces: `validatePhoto(file: File): void` (throws `UploadError('badType'|'tooBig')`); `encodePhoto(file: File): Promise<string>` (Image + object URL → canvas ≤1280 px long edge → `toDataURL('image/jpeg', 0.78)`; browser-only, covered in Task 7).
- Produces: `usePhotoUpload(): { upload: (file: File) => Promise<string>; uploading: boolean }` — validates then encodes, busy counter as before.
- Produces: `useVote().vote(id: number, photo?: string | string[])` — normalizes to array, calls `upvoteLocalReport(id, photos)`; messages: new vote → `upvoteThanks`; repeat with photos → ok `evidenceSaved`; repeat without → not-ok `alreadyVoted`; `LocalStoreError` quota → `t('storageFull')`.
- Produces i18n keys (en+ar): `storageFull` ("Browser storage is full — remove some photos and retry." / "ذاكرة المتصفح ممتلئة — أزل بعض الصور وحاول مجدداً."), `provenanceDelete` ("Merged reports keep their history and cannot be deleted." / "البلاغات المدموجة تحتفظ بسجلها ولا يمكن حذفها.").

- [ ] **Step 1:** Write failing tests: `validatePhoto` rejects `text/plain` and an 11 MB jpeg with the right `UploadError.key`, accepts a small png.
- [ ] **Step 2:** Run test → FAIL.
- [ ] **Step 3:** Implement codec + hooks as specified; add the two i18n keys in en and ar.
- [ ] **Step 4:** Run test → PASS; root typecheck → exit 0.
- [ ] **Step 5:** Commit `Encode visitor photos in the browser and restore evidence votes`.

### Task 4: Report creation with photos

**Files:**
- Modify: `src/lib/local-reports.ts` (`NewLocalReport` gains `photos?: string[]`; `createLocalReport` stores them, default `[]`)
- Modify: `src/components/report-modal.tsx`
- Test: `src/lib/local-reports.test.ts` (creation case)

**Interfaces:**
- Consumes: Task 2 `upvoteLocalReport(id, photos)`, Task 3 `usePhotoUpload`/`useVote`.
- Produces: report modal stage 1 shows `PhotoPicker` again; `step1Ok = photos.length > 0 && location.trim().length > 0`; draft in sessionStorage includes `photos`; `doCreate` passes photos; duplicate "same issue" calls `vote(r.id, photos)`.

- [ ] **Step 1:** Add failing test: `createLocalReport` with photos stores them and keeps invariant.
- [ ] **Step 2:** Run → FAIL. Implement store change.
- [ ] **Step 3:** Restore the photo stage in `report-modal.tsx` following the `main` version (`git show main:artifacts/fixsyria/src/components/report-modal.tsx`): photos state, PhotoPicker in stage 1, `needPhoto` button label, draft validation with photos; keep the POC's local create/nearby-duplicate flow and `localReportNote`.
- [ ] **Step 4:** Run test → PASS; root typecheck → exit 0; `corepack pnpm run build` → exit 0.
- [ ] **Step 5:** Commit `Restore photo-first report creation in the local demo`.

### Task 5: Manage view restored (board, statuses, proof, delete)

**Files:**
- Modify: `src/App.tsx`, `src/components/top-bar.tsx`, `src/pages/admin.tsx`, `src/lib/i18n.tsx`

**Interfaces:**
- Consumes: Task 2 `updateLocalReport`/`deleteLocalReport`/`getLocalReport`, `useLocalReportList` (existing), Task 3 photo hooks.
- Produces: route `/admin` → `Admin`; Map/Manage pill in `NavControls` with the location→`adminMode` sync effect (restore from `main`); `Logo` keeps href `/` and resets adminMode.
- Produces: `demoNote` gains " Changes stay in this browser." / " التغييرات محفوظة في هذا المتصفح فقط." appended (en+ar); `storageFull`/`provenanceDelete` keys come from Task 3.

- [ ] **Step 1:** Add the route and pill (restore `main`'s `NavControls` pill + sync effect; keep POC's `/` logo target).
- [ ] **Step 2:** Port `admin.tsx` data layer: `useReportUpdate.run` calls `updateLocalReport` (keep async signature, drop react-query sync); `refresh` = `getLocalReport`; board list = `useLocalReportList({ sort: 'priority', ...(city ? { city } : {}) })`; `DeleteConfirm` calls `deleteLocalReport`, maps `provenance` → `t('provenanceDelete')`, `quota` → `t('storageFull')`; proof saves call `updateLocalReport(id, { repairPhotos })` with the existing saveErr/retry banner on throw; `proofDraft` accepts `data:` and `/images/` values (drop the `/api/storage` regex); remove POLL, the intent-resume effect and `useAuth` import; drag/tabs/minimap/counts unchanged.
- [ ] **Step 3:** Append the browser-local clause to `demoNote` (en+ar).
- [ ] **Step 4:** Root typecheck → exit 0; build → exit 0.
- [ ] **Step 5:** Commit `Restore the Map/Manage demo toggle on local data`.

### Task 6: Local duplicate merging UI

**Files:**
- Modify: `src/components/report-merging.tsx`

**Interfaces:**
- Consumes: Task 2 `mergeLocalReports(sourceId, targetId, guards)`, `LocalStoreError`, `useLocalReportList`.
- Produces: `MergeControl` candidates from the local list (same city default, all-cities checkbox, search filter unchanged); confirm calls `mergeLocalReports` with both `updatedAt` guards; `LocalStoreError` kind `conflict` → existing conflict banner + refresh; other errors → message. No react-query.

- [ ] **Step 1:** Port `MergeControl` as specified; `MergedHistory`/`SupportBreakdown` stay as-is (they already render local fields).
- [ ] **Step 2:** Root typecheck → exit 0; build → exit 0; full test suite → PASS.
- [ ] **Step 3:** Commit `Merge duplicates against the local store with conflict handling`.

### Task 7: Docs, full verification, deployment hand-off

**Files:**
- Modify: repo-root `README.md`, repo-root `AGENTS.md` (branch copies: Manage is part of the demo; photos stored as data URLs; v2 key; test command)

- [ ] **Step 1:** Update docs wording.
- [ ] **Step 2:** Full gate at repo root: `corepack pnpm run typecheck`, `corepack pnpm run build`, `corepack pnpm --filter @workspace/fixsyria run test` — all exit 0.
- [ ] **Step 3:** Browser pass against `corepack pnpm run dev` (http://localhost:5173): 19 seeded reports with photos + Arabic toggle; create report with photo; upvote once, second rejected; Manage pill opens board; drag card between columns; attach proof photo → resolve; merge the Al-Mazzeh pair; `/map?report=<sourceId>` opens target; delete blocked on merged target; reload persists; second tab syncs; clear site data reseeds; DevTools shows zero `/api/**` requests; check RTL + dark mode on the board.
- [ ] **Step 4:** Commit `Document the restored Manage demo and verification steps`.
- [ ] **Step 5:** Hand the owner the Cloudflare Pages settings: connect repo, branch `cloudflare-pages-poc`, root `/`, build `pnpm run build`, output `artifacts/fixsyria/dist/public`, env `PNPM_VERSION=10.34.10` if the image ignores the pin. Push the branch only when the owner asks.
