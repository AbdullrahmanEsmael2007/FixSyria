# FixSyria hosting POC

This branch builds a static, browser-only demo. It has no application API, database, account system, or login. The landing page has been removed; the map opens at `/`.

## Run and build

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm run dev
corepack pnpm run build
```

The production files are written to `artifacts/fixsyria/dist/public`. Deploy that directory to a static host. No server process or environment secrets are required.

The reports in `artifacts/fixsyria/src/lib/demo-reports.json` are illustrative shared seed content. New reports and votes are saved to the visitor's browser `localStorage`; they persist in that browser but are not uploaded or visible to other visitors. Clearing site data resets the visitor's changes and reloads the demo reports.

Map tiles are loaded directly from OpenStreetMap and include attribution. The map therefore needs an internet connection and must follow the OpenStreetMap tile usage policy.
