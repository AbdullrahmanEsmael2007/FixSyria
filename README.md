# FixSyria Cloudflare Pages POC

This branch builds a static, browser-only demo. It has no application API, database, account system, or login. The landing page has been removed; the map opens at `/`, and the Map/Manage switch in the header opens a demo management board at `/admin` that edits the same browser-local data without any account.

## Run and build

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm run dev
corepack pnpm run build
corepack pnpm --filter @workspace/fixsyria run test
```

The production files are written to `artifacts/fixsyria/dist/public`. No server process or environment secrets are required. The test command runs the vitest suite for the browser-local report store and the photo codec.

## Deploy with Cloudflare

Two shapes work with no code changes. The live demo for this branch is served at `https://fixsyria.abdullrahman4it.workers.dev`.

**Worker with connected Git (the `fixsyria` Worker).** The root `wrangler.jsonc` defines an assets-only Worker that serves the build output with SPA fallback, so `/map` and `/admin` resolve. In the Worker's build settings use: production branch `cloudflare-pages-poc`, build command `pnpm install && pnpm run build`, deploy command `npx wrangler deploy`, and the build environment variable `PNPM_VERSION` = `10.34.10`.

**Cloudflare Pages.** Connect this repository and the `cloudflare-pages-poc` branch with root directory `/`, build command `pnpm install && pnpm run build`, build output directory `artifacts/fixsyria/dist/public`, and `PNPM_VERSION` = `10.34.10`. Pages serves the Vite build, and `public/_redirects` routes app paths such as `/map` back to the SPA entry point.

The root `package.json` pins pnpm 10.34.10 for frozen-lockfile installs; Cloudflare build images default to an older pnpm unless `PNPM_VERSION` is set, which otherwise causes `ERR_PNPM_LOCKFILE_CONFIG_MISMATCH`.

The reports in `artifacts/fixsyria/src/lib/demo-reports.json` are illustrative shared seed content (19 reports across Damascus, Aleppo, Homs and Latakia). New reports, photos, votes, status changes and merges are saved to the visitor's browser `localStorage` under `fixsyria:local-reports:v2`; they persist in that browser but are not uploaded or visible to other visitors. Photos never leave the browser: uploads are downscaled to at most 1280 px and stored as compressed JPEG data URLs (up to 5 per report). Clearing site data resets the visitor's changes and reloads the demo reports. The Manage view and merges are a public demonstration on this local data — not secure staff access.

Map tiles are loaded directly from OpenStreetMap and include attribution. The map therefore needs an internet connection and must follow the OpenStreetMap tile usage policy.
