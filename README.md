# FixSyria Cloudflare Pages POC

This branch builds a static, browser-only demo. It has no application API, database, account system, or login. The landing page has been removed; the map opens at `/`.

## Run and build

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm run dev
corepack pnpm run build
```

The production files are written to `artifacts/fixsyria/dist/public`. No server process or environment secrets are required.

## Deploy with Cloudflare Pages

Connect this repository to Cloudflare Pages and use the `cloudflare-pages-poc` branch:

- **Root directory:** `/` (repository root)
- **Build command:** `pnpm run build`
- **Build output directory:** `artifacts/fixsyria/dist/public`

The root `package.json` pins pnpm 10.34.10 for frozen-lockfile installs. If the build image does not honor that pin, set the Pages environment variable `PNPM_VERSION` to `10.34.10`. Pages serves the Vite build, and `public/_redirects` routes app paths such as `/map` back to the SPA entry point.

The reports in `artifacts/fixsyria/src/lib/demo-reports.json` are illustrative shared seed content. New reports and votes are saved to the visitor's browser `localStorage`; they persist in that browser but are not uploaded or visible to other visitors. Clearing site data resets the visitor's changes and reloads the demo reports.

Map tiles are loaded directly from OpenStreetMap and include attribution. The map therefore needs an internet connection and must follow the OpenStreetMap tile usage policy.
