import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

type PgPool = InstanceType<typeof Pool>;

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
);

let pool: PgPool;
let db: NodePgDatabase<typeof schema>;

if (process.env.DATABASE_URL) {
  pool = new Pool({ connectionString: process.env.DATABASE_URL });
  db = drizzle(pool, { schema });
} else {
  const pgliteDataDir =
    process.env.PGLITE_DATA_DIR ?? path.join(repoRoot, ".local", "pglite");
  console.log(
    `[db] DATABASE_URL is not set; using embedded PGlite database at ${pgliteDataDir}`,
  );
  mkdirSync(pgliteDataDir, { recursive: true });
  const pglitePackage = "@electric-sql/pglite";
  const { PGlite } = await import(pglitePackage);
  const { drizzle: drizzlePglite } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const client = new PGlite(pgliteDataDir);
  const pgliteDb = drizzlePglite(client, { schema });
  // Committed SQL migrations keep the embedded database in sync on every boot;
  // an external Postgres is still managed with `pnpm --filter @workspace/db run push`.
  await migrate(pgliteDb, {
    migrationsFolder: path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      "..",
      "drizzle",
    ),
  });
  pool = {
    query: (text: string, params?: unknown[]) => client.query(text, params),
    end: () => client.close(),
  } as unknown as PgPool;
  db = pgliteDb as unknown as NodePgDatabase<typeof schema>;
}

export { pool, db };

export * from "./schema";
