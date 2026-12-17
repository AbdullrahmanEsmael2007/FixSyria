import { mkdirSync } from "fs";
import { defineConfig } from "drizzle-kit";
import path from "path";

const schema = path
  .join(__dirname, "./src/schema/index.ts")
  .replace(/\\/g, "/");

const pgliteDataDir =
  process.env.PGLITE_DATA_DIR ??
  path.resolve(__dirname, "..", "..", ".local", "pglite");

// PGlite creates only its own directory, so the parent must exist first.
mkdirSync(pgliteDataDir, { recursive: true });

export default process.env.DATABASE_URL
  ? defineConfig({
      schema,
      dialect: "postgresql",
      dbCredentials: {
        url: process.env.DATABASE_URL,
      },
    })
  : defineConfig({
      schema,
      dialect: "postgresql",
      driver: "pglite",
      dbCredentials: {
        url: pgliteDataDir,
      },
    });
