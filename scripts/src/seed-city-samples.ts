import { readFile } from "node:fs/promises";
import { randomInt } from "node:crypto";
import { db, reportsTable, pool } from "@workspace/db";
import { sql } from "drizzle-orm";
import { citySamples } from "./city-samples";
import { logger } from "./seed-logger";

const assets = JSON.parse(await readFile(new URL("../../artifacts/fixsyria/src/lib/city-sample-photos.json", import.meta.url), "utf8")) as {
  reports: { key: string; photos: string[]; repairPhotos: string[] }[];
};
try {
  await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(9264138)`);
    const existing = await tx.select({ title: reportsTable.title, city: reportsTable.city }).from(reportsTable);
    const known = new Set(existing.map(r => `${r.city}:${r.title}`));
    const scores = new Set<number>();
    const additions = citySamples.filter(s => !known.has(`${s.city}:${s.title}`)).map(sample => {
      const media = assets.reports.find(r => r.key === sample.key);
      if (!media?.photos.length || (sample.status === "resolved" && !media.repairPhotos.length)) {
        throw new Error(`Missing prepared images for ${sample.key}; no reports were inserted.`);
      }
      let upvotes = randomInt(7, 487);
      while (scores.has(upvotes)) upvotes = randomInt(7, 487);
      scores.add(upvotes);
      const createdAt = new Date(Date.now() - randomInt(18, 337) * 3600000);
      const { key: _key, scene: _scene, ...report } = sample;
      return {
        ...report, category: report.category === "hazard" ? "potential" : report.category,
        upvotes, urgent: "urgent" in sample && sample.urgent,
        photos: media.photos, repairPhotos: media.repairPhotos,
        createdAt, updatedAt: new Date(createdAt.getTime() + randomInt(1, 17) * 3600000),
      };
    });
    if (additions.length) await tx.insert(reportsTable).values(additions);
    logger(`Added ${additions.length} varied illustrative reports across Damascus, Aleppo, Homs and Latakia. Existing reports were preserved.`);
  });
} finally { await pool.end(); }
