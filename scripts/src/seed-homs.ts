import { db, reportsTable, pool } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { homsSamples } from "./homs-samples";
import { logger } from "./seed-logger";

try {
  await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(9264138)`);
    const existing = await tx.select({title:reportsTable.title}).from(reportsTable).where(eq(reportsTable.city,"Homs"));
    const titles = new Set(existing.map(r => r.title));
    const missing = homsSamples.filter(s => !titles.has(s.title));
    if(missing.length) await tx.insert(reportsTable).values(missing.map((s,i)=>({
      ...s,createdAt:new Date(Date.now()-(i+1)*3600000*3),
    })));
    logger(`Added ${missing.length} illustrative Homs reports; existing reports preserved`);
  });
} finally { await pool.end(); }
