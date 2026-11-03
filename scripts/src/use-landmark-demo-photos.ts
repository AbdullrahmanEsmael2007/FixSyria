import {readFile} from "node:fs/promises";
import {db,reportsTable,pool} from "@workspace/db";
import {and,eq,sql} from "drizzle-orm";

type Sample={city:string;title:string;photos:string[];repairPhotos?:string[];remove:string[]};
const manifest=JSON.parse(await readFile(new URL("../../artifacts/fixsyria/src/lib/landmark-photos.json",import.meta.url),"utf8")) as {reports:Sample[]};

try {
  await db.transaction(async tx=>{
    // Coordinate with the report mutation lock; never replace resident uploads.
    await tx.execute(sql`select pg_advisory_xact_lock(9264137)`);
    for(const sample of manifest.reports) {
      const [row]=await tx.select().from(reportsTable).where(and(eq(reportsTable.city,sample.city),eq(reportsTable.title,sample.title)));
      if(!row || !row.photos.some(p=>p.startsWith("/images/sample-"))) continue;
      const photos=[...new Set([...sample.photos,...row.photos.filter(p=>!sample.remove.includes(p))])];
      const repairPhotos=[...new Set([...(sample.repairPhotos??[]),...row.repairPhotos.filter(p=>!sample.remove.includes(p))])];
      if(JSON.stringify(photos)===JSON.stringify(row.photos) && JSON.stringify(repairPhotos)===JSON.stringify(row.repairPhotos)) continue;
      await tx.update(reportsTable).set({photos,repairPhotos,updatedAt:new Date()}).where(eq(reportsTable.id,row.id));
      console.log(`Updated landmark sample #${row.id}: ${row.title}`);
    }
  });
} finally { await pool.end(); }
