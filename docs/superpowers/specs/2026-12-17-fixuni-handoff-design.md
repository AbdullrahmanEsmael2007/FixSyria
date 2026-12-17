# FixUni — handoff design

**Status:** approved design, ready for a fresh agent to plan and build.
**Date:** 2026-12-17
**Audience:** an agent with no prior context, starting from an empty repository.

> Copy this file into the new repository as `HANDOFF.md` at the root, then write the
> repo's own `AGENTS.md` from the "Run & operate" facts once they are true. Do not
> start work inside the FixSyria repository.

---

## 1. Intent

FixUni is a bilingual (English / Arabic) demo application for reporting problems
inside university buildings. A person picks a building, picks a floor, sees that
floor's **blueprint image**, and reports what is broken by dropping a pin on the
plan and attaching a photo. Other people support the report. A management view
moves it through statuses and attaches repair proof.

It is the indoor sibling of FixSyria (`C:\Users\abdul\FixSyria`,
<https://github.com/AbdullrahmanEsmael2007/FixSyria.git>), which does the same thing
for cities on a geographic map. The concept that carries over is
**report → community support → status → repair proof**, plus duplicate detection
and provenance-preserving merges. The concept that is replaced is *geography*:
there is no map, no tiles, no latitude/longitude, no distance in metres. Location
is a position on an uploaded floor-plan image, inside a named room.

**Why:** the owner wants the same civic-reporting idea applied to their university,
where "where is it?" means a room on a floor, not a street in a city. The hierarchy
(buildings, floors, rooms) must be editable in the app rather than fixed in code,
because the real campus layout will be entered later by whoever runs it.

**It is still a demo.** The Map/Manage switch is a public demonstration toggle, not
access control. Do not present it as security, and do not add a second role toggle.

## 2. Goals

1. Upload a floor-plan image per floor and have the whole app work around that image.
2. Rooms are shapes traced onto the image by an admin; they are selectable, labelled,
   and show how many open issues they hold.
3. A report is pinned to a precise point on the plan and belongs to a room.
4. The building / floor / room hierarchy is data, editable through the app, and can
   grow new levels later without a rewrite.
5. Full English/Arabic parity including right-to-left layout, and light/dark appearance.
6. Runs locally with no external services, no accounts, no API keys, no Docker.
7. Duplicate suggestions and merges that never destroy the original record.

## 3. Non-goals

- Real authentication, staff roles, or permissions enforcement.
- Sybil-resistant voting.
- Importing CAD/DXF/PDF plans, or reading room numbers off a plan automatically.
- Multi-tenant / multi-university hosting.
- Native mobile apps, offline mode, email or push notifications.
- The FixSyria early-access landing page and waitlist. FixUni opens straight into the app.
- Any geographic map, tile proxy, or basemap provider.

## 4. Anti-goals (failure even if it "works")

- Pins that drift when the window resizes, the plan is zoomed, or the image is replaced
  with a higher-resolution scan.
- A hierarchy hardcoded in the frontend. FixSyria's fatal shortcut was a `CITIES` array
  in `artifacts/fixsyria/src/lib/domain.ts`; do not repeat it with buildings.
- Layout edits that silently move, reassign, or delete existing reports.
- Sample imagery presented as evidence of real damage.
- A "secure admin" claim anywhere in the UI or docs while the toggle is public.

## 5. Approaches considered

| Approach | What it is | Trade-off |
| --- | --- | --- |
| **A. Traced rooms (chosen)** | Admin uploads the plan, clicks the corners of each room, names it. Rooms are polygons on the image; a pin inside one is filed under that room automatically. | More admin work up front and a polygon editor to build, but the picture genuinely carries the information and "same room" is a real fact. |
| B. Room list + pins | Admin uploads the plan and types a room list; reports pick a room from a menu and pin anywhere. | Fastest to build, but pin and room can disagree and the plan shows nothing about which room is which. |
| C. Grid cells | Admin lays a grid over the plan; cells are rooms. | Simple maths, but corridors, stairwells and odd-shaped labs fit grids badly. |

**The owner picked A.** Rectangles first (click two opposite corners) covers most
rooms; free polygons are a natural extension of the same data shape.

Two further calls the owner made explicitly:

- **Coordinates are relative to the image.** The owner described "an image that is
  N by M pixels, so you can determine the location". Implemented as normalized
  fractions (see §7) with the pixel size stored alongside, so the same fact survives
  resizing and re-scanning.
- **GitHub: create a repository only.** No new GitHub account is to be created by
  anyone. The repo lives under the owner's existing sign-in.

## 6. Domain model

Five tables. Names are suggestions; the shape is the requirement.

### `spaces` — the configurable hierarchy

One self-referencing tree for every level.

| column | notes |
| --- | --- |
| `id` | serial PK |
| `parentId` | FK to `spaces.id`, null for roots |
| `kind` | text, e.g. `building`, `floor`, `room` — validated against `space_kinds`, not a hardcoded enum |
| `name`, `nameAr` | bilingual display names |
| `code` | short label drawn on the plan, e.g. `204` |
| `ordinal` | integer for sibling ordering |
| `polygon` | jsonb array of `{x, y}` normalized points; rooms only, null elsewhere |
| `planPath` | storage path of the uploaded plan image; null when this node has no plan |
| `planWidth`, `planHeight` | intrinsic pixel size of that image |
| `planUpdatedAt` | timestamp |
| `archivedAt` | soft delete; never hard-delete a node that has reports |

### `space_kinds` — what makes the hierarchy configurable

`key`, `label`, `labelAr`, `ordinal`, `canHoldPlan` (bool), `canBeArea` (bool).
Seeded with `building` (plan: yes, area: no) → `floor` (plan: yes, area: no) →
`room` (plan: no, area: yes). Adding a `wing` or `campus` level later is a row insert
plus a parent change, not a migration. The UI must render breadcrumbs and cascading
selectors by walking the tree, never by assuming exactly three levels.

**Tree rules (builder's call, settled here):**

- Any node may be parented under any other node, with two exceptions: no cycles
  (a node cannot become its own descendant), and a node carrying a plan image or
  reports cannot be moved under a different plan-bearing node without the
  re-pinning flow in §7.11. Kind `ordinal` is a display hint, not a nesting constraint.
- **A report needs a plan, not a floor.** Its `planSpaceId` is the nearest ancestor
  (or the node itself) that has a plan image. A building with a plan and no floors
  can therefore take reports directly.
- `canBeArea` marks the kinds that may be recorded as a report's `roomId`. It never
  means "required": a pin outside every area is valid (§7.7). Candidate areas are
  **all descendants of the plan node** whose kind has `canBeArea`, at any depth — so
  inserting a `wing` between floor and room changes nothing in the query.
- Rooms are looked up by walking descendants, never by `parentId = floorId`.

### `reports`

`id`, `title`/`titleAr`, `description`/`descriptionAr`, `category`, `status`,
`planSpaceId` (FK to the plan-bearing node, normally a floor), `roomId` (FK to a room
node, nullable), `x`, `y` (normalized pin, real numbers in `[0,1]`), `photos[]`,
`repairPhotos[]`, `upvotes`, `urgent`, `needsLocation` (bool, see §7.11),
`mergedIntoId`, `mergedAt`, `creationKey`,
`creationFingerprint`, `createdAt`, `updatedAt`.

`category` set for a campus: `electrical`, `lighting`, `water`, `furniture`,
`hvac`, `network`, `structure`, `cleanliness`, `potential`. Keep `potential` — it is
the preventive category from FixSyria ("hazard before failure": a cracked ceiling
panel, a sparking socket) and it is the most interesting one indoors.

`status`: `pending` → `scheduled` → `in_progress` → `resolved`. **A report cannot
become `resolved` until repair photos are saved.** Enforce this on the server, not
only in the UI.

### `report_votes`

One row per voter identity per report. Identity is a browser token for anonymous
demo use. Unique on `(reportId, voterKey)`.

### `report_merges`

Immutable provenance: `sourceId`, `targetId`, `mergedAt`, `actorLabel`. Originals are
archived, never deleted. Redirects are flattened when a target is itself merged later.
Merged records cannot be deleted through the demo UI or API — that would break old links.

## 7. The coordinate contract (most important section)

This is where an indoor app is won or lost. Follow it exactly.

1. **Storage is normalized.** Every point — room polygon vertices and report pins —
   is `{x, y}` with `0 ≤ x ≤ 1`, `0 ≤ y ≤ 1`, measured from the **top-left of the
   plan image**, x to the right, y downward. Never store screen pixels.
2. **The image's intrinsic pixel size is stored** (`planWidth`, `planHeight`) when the
   admin uploads it, read from the decoded file on the server. It is used for display
   and for the admin's pixel readout, never as the coordinate space.
3. **Rendering.** Draw the plan as an `<img>` and overlay an absolutely positioned
   `<svg>` with `viewBox="0 0 {planWidth} {planHeight}"` and the same box size as the
   rendered image. Convert normalized → viewBox by multiplying by `planWidth` /
   `planHeight`. Use `vector-effect="non-scaling-stroke"` on room outlines so lines
   stay crisp at any zoom. Do **not** use `viewBox="0 0 1 1"` with
   `preserveAspectRatio="none"`: it stretches strokes and text.
4. **Labels are HTML, not SVG text**, positioned with `left: x * 100%`,
   `top: y * 100%` inside the image box, so Arabic room names shape and wrap correctly.
5. **Pointer → normalized** uses the *image element's* bounding rect, not the page or
   the wrapper:
   `x = (clientX - rect.left) / rect.width`, `y = (clientY - rect.top) / rect.height`.
   This stays correct under zoom, pan, scroll and device pixel ratio. Clamp to `[0,1]`.
6. **Right-to-left must not mirror the plan.** Force `direction: ltr` on the plan
   canvas even when the document is `dir="rtl"`, otherwise every x coordinate flips.
   Arabic labels inside the canvas keep their own `dir="rtl"`.
7. **Room inference.** On submit, the server determines the room by ray-casting
   point-in-polygon over the rooms of that plan space. If several contain the pin,
   choose the smallest-area polygon. If none contains it, `roomId` stays null: the
   report is still valid, appears as "not inside a room", and management can assign it.
   The client may preview the inferred room, but the server's answer wins.
8. **Validation.** Pin within `[0,1]`; polygon has 3–64 vertices, each within `[0,1]`,
   area above a small epsilon. Reject anything else with a clear message.
9. **Replacing a plan image.** Normalized geometry survives a re-scan of the same plan
   at a different resolution with no changes at all. If the new image's aspect ratio
   differs from the old by more than ~2%, warn the admin that rooms may need re-tracing
   and keep the existing geometry. Never silently discard or rescale rooms.
10. **Deleting and archiving spaces.** A node with reports cannot be hard-deleted.
    Offer archive, or reassign its reports first. Archiving is reversible and is a
    label, not a hiding place: reports on an archived node **stay reachable by direct
    link, stay votable, and stay fully manageable in Manage**. They drop out of the
    default Explore list and are shown with an "archived area" badge; a filter brings
    them back. Archiving a node archives its descendants for display purposes only —
    it never changes any report's stored location.
11. **Moving a report to another area.** Within the same plan image, reassignment
    keeps the pin as it is: the coordinates still mean the same place. Moving a report
    to a **different plan image** must never keep the old `x`/`y` — that would point at
    an unrelated wall. The API clears the pin, sets a `needsLocation` flag, and the
    report is shown in Manage as "needs a location" until someone pins it on the new
    plan. Reject any request that tries to set a new `planSpaceId` while keeping the
    old coordinates.
12. **Plan upload formats.** Accept **PNG, JPEG and WebP only**. Read the intrinsic
    pixel size on the server from the decoded file (a small image-size dependency is
    fine) and reject a file that cannot be decoded. SVG is deliberately not accepted:
    uploaded SVG is active content and the sibling project serves user uploads
    publicly, which is a script-injection risk with no upside here. Set
    `X-Content-Type-Options: nosniff` on served uploads regardless. PDF/CAD import is
    a non-goal; an admin exports a plan to PNG before uploading.
13. **Redrawing a room never re-files existing reports.** `roomId` is frozen at
    submission: it records the room the reporter was pointing at, and it stays that
    room even if the outline later moves, shrinks, or splits. The owner's reasoning:
    every report carries a real photo, so a human can work out the true spot even when
    a pin ends up on the wrong side of a new wall — the photo is the evidence, the pin
    is a convenience. On saving an edited outline, the server reports which existing
    reports now fall outside their recorded room (or inside a different one) and the
    Layout screen shows that list as a warning. Changing any of them is a separate,
    explicit per-report action (§7.11), never a side effect of drawing. Rooms with
    reports may therefore be re-traced freely.

## 8. Screens

### Explore (default, `/`)

```
┌─ Engineering Building ▾ ── Floor 2 ▾ ─────────────────┐
│  ┌────────┬────────┬─────────┐   Room 204             │
│  │ 201 ●2 │ 202    │ 203 ●1  │   Lab · 3 open         │
│  ├────────┴───┬────┴─────────┤   • Projector dead     │
│  │  corridor  │ 204 ●3  ◀── │   • Socket sparking    │
│  └────────────┴──────────────┘   [Report here]        │
└───────────────────────────────────────────────────────┘
```

- Cascading selectors driven by the space tree; breadcrumbs above the plan.
- The plan fills the main area, pan/zoomable, rooms tinted by open-issue count and
  outlined on hover; clicking a room filters the issue list to it.
- Side list of reports with search, category filter, status filter, and sort
  (`priority` by support, `recent`, `most in this room`). No "near me" — there is no
  geolocation indoors.
- A room with no plan uploaded yet shows a clear empty state telling the admin to
  upload one, not a broken image.

### Report dialog (two steps, mirroring FixSyria's proven flow)

1. *Where is it, and what does it look like?* — pick the spot on the plan (pin
   draggable), room shown as inferred, photos added by drag/drop or camera.
2. *Tell us what is broken* — category, title, description.

Submit is disabled until there is at least one photo, a pin, and no upload in flight.
If an open report exists in the same room and category, show the duplicate step:
**same issue** (attach your photos, add one support vote) or **different issue**
(create a new report). The resident always chooses; never auto-merge on submit.

### Report detail

Photos, pin highlighted on a small plan thumbnail, status timeline, support count,
before/after repair photos once resolved, and merge history when relevant. Old links
to a merged report resolve to the target.

### Manage (`/manage`)

Kanban over the four statuses with drag between columns and explicit prev/next
buttons, per-status counts, building/floor filter, and a small plan overview.
Per-report panel: change status, upload repair proof (required before `resolved`),
assign a room when the pin fell outside one, merge duplicates after reviewing both
sides, delete behind a confirmation dialog. Merged reports cannot be deleted.

### Layout (`/layout`, management side)

This is the screen that makes the hierarchy configurable.

- Tree editor: add / rename / reorder / reparent / archive nodes at any level, with
  bilingual names and short codes.
- Upload a plan image for any node whose kind `canHoldPlan`. Show its pixel size.
- Trace rooms: click two opposite corners for a rectangle, or click successive
  vertices for a polygon; name it; drag vertices to adjust; delete a room that has
  no reports. Show a live pixel and normalized readout while drawing.
- After saving an edited outline, show the list of reports whose pin no longer matches
  their recorded room, with a link to each. Editing is never blocked by existing
  reports, and no report is re-filed automatically (§7.13).
- Snap-to-grid optional, off by default. Undo the last vertex while drawing.

## 9. Behaviour carried over from FixSyria (reimplement, do not fork)

- **Duplicate suggestions:** open reports in the **same room and category** first,
  then same plan space with a different category. No distance calculation anywhere.
- **Support:** one vote per browser per report, deduplicated on merge. Seeded support
  numbers are carried separately and labelled as demo counts, not verified people.
- **Merging:** review both reports and the target's status; archive sources; flatten
  redirects; union photo arrays without truncating old evidence; keep source
  descriptions, locations, photos and repair proof reachable; block deletion of
  merged records.
- **Concurrency:** take one transaction-level advisory lock for all report mutations
  so creation, contributions and merges cannot race. Creation is idempotent via a
  client-supplied submission UUID plus a payload fingerprint — a retry returns the
  existing report instead of creating a second one.
- **Statuses:** `resolved` requires saved repair photos, enforced server-side.
- **Demo persona:** a cookie (e.g. `fu_demo_role`) set by the Map/Manage switch. Both
  personas can upload and report; Manage can additionally update, merge and delete.
- **Bilingual:** every string in English and Arabic, RTL layout, localized relative
  dates. No English-only fallbacks in shipped UI.
- **Missing photos:** render the labelled "no photo" placeholder when an image fails
  to load, never a broken image icon.

## 10. Recommended stack

Reuse the stack the sibling project proved on this machine. It is a recommendation,
not a constraint — but deviating costs the known-good Windows behaviour below.

- pnpm workspaces with a version catalog; `minimumReleaseAge: 1440` kept as a
  supply-chain guard.
- Frontend: React 19.1, Vite 7, TypeScript 5.9, Tailwind 4, wouter for routing,
  TanStack Query for data, Radix primitives in the shadcn style, lucide icons,
  framer-motion for transitions.
- Backend: Express 5 run with tsx, pino logging, cookie-parser.
- Data: Drizzle ORM 0.45 with `pg` 8 when `DATABASE_URL` is set, otherwise embedded
  PGlite 0.5.16 with committed migrations applied on boot. No Docker, no external DB
  required for a first run.
- Contract: an OpenAPI file as the single source of truth, with orval generating the
  typed client and zod schemas. Regenerate after every spec change.
- **No Leaflet, no react-leaflet, no tile provider.** The plan canvas is an image plus
  SVG. Pan/zoom can be hand-rolled with a transform or use a small library — builder's call.

### Windows facts that cost real time to learn

- Use `corepack pnpm`, not plain `pnpm`; it may not be on PATH.
- Nested pnpm calls inside lifecycle scripts fail here. Keep root `dev`/`build`/
  `typecheck` scripts as plain `node ./scripts/*.mjs` that spawn workspace commands.
- PGlite allows **one process** on its data directory. A second process reading it
  sees stale data and can corrupt it. Any script that writes directly to the DB while
  the API is running must require an external `DATABASE_URL` and refuse otherwise.
- tsx does not watch: restart the API after backend edits. Vite HMR covers the frontend.
- Prefer committed migrations applied at boot over `drizzle-kit push` for first run.
- Keep throwaway test scripts outside the repository.

## 11. Repository bootstrap (first task)

The owner creates no new GitHub account. Use their existing sign-in.

1. Create a sibling folder, e.g. `C:\Users\abdul\FixUni`, and `git init -b main` inside it.
2. `gh` is **not installed** on this machine. Install it (e.g. `winget install --id GitHub.cli`)
   and run `gh auth login`; the owner completes the browser sign-in.
3. `gh repo create FixUni --private --source . --remote origin --description "Bilingual campus issue reporting on building blueprints"`
   — private initially; the owner can flip it public later.
4. `.gitignore` must cover `node_modules`, `dist`, `.local`, `.env*`, `*.log`.
   Never commit the local database, uploaded files, or secrets.
5. First commit only after the scaffold typechecks and builds. Write `AGENTS.md` with
   the real run commands, then commit it by path.
6. Do not copy FixSyria's git history, its `.local` data, or any Replit remnants.

## 12. Seed data

- One demo building ("Engineering Building" / "كلية الهندسة") with two floors and
  six to eight rooms each, all created through the same API the Layout screen uses.
- Plan images: **draw them yourself as simple, clean floor plans**. Author them as SVG
  for readability, then rasterize to PNG once with a committed script (a dev-only
  dependency in the scripts package) and commit the PNGs, since uploads are raster-only
  (§7.12). They are honest illustrations and need no external service. Do not use real
  university plans, and do not generate photorealistic "damage" imagery.
- Around a dozen illustrative reports across categories and statuses, each labelled
  illustrative. Seeded reports may have **no photos** and show the labelled placeholder;
  this avoids inventing evidence. Exercise the real upload path in tests instead.
- Seeding must be idempotent and must never modify existing reports.

## 13. Verification bar

The project is not done until all of these pass on a clean clone:

1. `corepack pnpm run typecheck` — exit 0.
2. `corepack pnpm run build` — exit 0.
3. Cold start: delete `.local`, start the app, confirm the database is created,
   migrations apply, and the seeded building loads.
4. API smoke script covering: create the space tree; upload a plan and read back its
   pixel size; trace a room; create a report with a photo; **fetch the uploaded bytes
   back and check the length, not just the status code**; pin outside any room stays
   valid with a null room; duplicate suggestion appears for same room + category;
   one vote per browser; merge redirects an old link and keeps the source reachable;
   `resolved` is refused without repair proof; deleting a merged report is refused;
   moving a report to another plan clears its pin and flags it; archiving a room keeps
   its reports reachable and votable; a report pinned on a floor with no traced rooms
   is accepted; an SVG upload is rejected; re-tracing a room leaves every existing
   report's recorded room untouched and returns the mismatch list.
5. Browser end-to-end: pick building → floor, click a room, report with a photo,
   see the pin land in the right place **after resizing the window and after zooming**,
   then resolve it in Manage with repair proof.
6. Arabic pass: switch language, confirm RTL layout, and confirm the plan and its pins
   are **not** mirrored.

## 14. Suggested build order

- **M0** Repository, workspace scaffold, typecheck and build green, `AGENTS.md`.
- **M1** Database, migrations, embedded fallback, OpenAPI contract and codegen.
- **M2** Space tree API + Layout screen with add/rename/reorder/reparent.
- **M3** Plan upload, pixel-size capture, image rendering with the coordinate contract.
- **M4** Room tracing (rectangles first), labels, hover, open-issue counts.
- **M5** Report creation with pin + photos, server-side room inference, duplicate step.
- **M6** Explore list, filters, detail view, support voting.
- **M7** Manage kanban, repair proof, merging with provenance, delete guards.
- **M8** Arabic/RTL pass, dark mode, seed data, full verification battery.

## 15. Decisions already made (do not reopen)

- Traced rooms, not a room list or a grid.
- Name: **FixUni**; Arabic **أصلح الجامعة**.
- Demo personas, public Manage toggle, no real auth.
- Normalized coordinates with stored pixel size.
- Reports keep photographic evidence; the plan is a static uploaded image.
- Redrawing a room leaves existing reports filed where they were reported; the photo,
  not the pin, is the evidence of where the problem is.
- New repository, no new GitHub account.
- No geographic map, no waitlist landing page.

## 16. Left to the builder

- Pan/zoom implementation, polygon-editing affordances, snapping, undo depth.
- Exact visual design, spacing, colour system, dark-mode treatment of the plan image.
- Search implementation and list pagination.
- Whether to introduce a `wing` level in the seed data (the schema must allow it either way).
- Overlap policy beyond "smallest polygon wins", and self-intersecting polygon handling.
- Test tooling choice, provided the verification bar in §13 is met.

## 17. Reference material

The sibling project is available to read at `C:\Users\abdul\FixSyria`. Useful files:

- `AGENTS.md` — the operating conventions and boundaries worth imitating.
- `lib/db/src/index.ts` — the external-Postgres-or-embedded-PGlite switch.
- `lib/db/src/schema/reports.ts` — report, vote and merge table shapes.
- `artifacts/api-server/src/lib/reports.ts` — advisory lock, idempotent creation,
  duplicate query, merge flattening (the Haversine part is what you are replacing).
- `artifacts/api-server/src/routes/report-merges.ts` — provenance-preserving merge.
- `artifacts/fixsyria/src/components/report-modal.tsx` — the two-step report flow.
- `artifacts/fixsyria/src/pages/admin.tsx` — kanban, repair-proof gating, delete guards.
- `artifacts/fixsyria/src/lib/i18n.tsx` — bilingual string catalogue pattern.

Read them for patterns. **Do not fork the repository, do not port the map, and do not
carry over any Replit-specific code or storage assumptions.**