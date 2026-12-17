import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { eq, inArray, or } from "drizzle-orm";

// This regression writes rows straight through @workspace/db while the API writes over
// HTTP. The embedded PGlite database under .local/pglite is driven by a single process
// and never sees another process's commits, so those assertions would be meaningless -
// and the concurrent writer risks corrupting the local demo data. Require a shared Postgres.
if (!process.env.DATABASE_URL) {
  console.error(
    "verify-duplicates requires DATABASE_URL: it needs the same Postgres the API uses.\n" +
      "The embedded PGlite database (.local/pglite) is single-process, so direct writes\n" +
      "from this script would be lost. Run the API against DATABASE_URL to use this check.",
  );
  process.exit(1);
}

const { db, reportsTable, reportMergesTable, pool } = await import("@workspace/db");

// Integration regression against the development API. Only this run's rows are removed.
const origin = process.env.API_URL ?? "http://localhost:3001";
const base = `${origin}/api`;
const marker = `Duplicate regression ${randomUUID().slice(0,8)}`;
const ids = new Set<number>();
const a=randomUUID(), b=randomUUID();
async function call(path:string,method="GET",body?:unknown,voter=a,role="admin") {
  const res=await fetch(base+path,{method,headers:{"Content-Type":"application/json",Cookie:`fixsyria_voter=${voter}; fs_demo_role=${role}`},
    ...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data:any=res.status===204?null:await res.json();
  return {status:res.status,data};
}
async function upload(name:string) {
  const bytes=await readFile(new URL(`../../artifacts/fixsyria/public/images/${name}`,import.meta.url));
  const r=await call("/storage/uploads/request-url","POST",{name,size:bytes.length,contentType:"image/jpeg"});
  assert.equal(r.status,200);
  // In local-disk mode uploadURL is a root-relative path; signed provider URLs stay absolute.
  const put=await fetch(new URL(r.data.uploadURL, origin),{method:"PUT",headers:{"Content-Type":"image/jpeg",Cookie:"fs_demo_role=admin"},body:bytes});
  assert.ok(put.ok,`Upload failed ${put.status}`);
  return "/api/storage"+r.data.objectPath;
}
function input(title:string,photos:string[],lat=34.79,lng=36.81,category="roads") {
  return {title:marker+" "+title,description:"Original description retained as provenance",category,city:"Homs",location:"Isolated integration-test location",
    lat,lng,photos,idempotencyKey:randomUUID()};
}
async function create(data:ReturnType<typeof input>,allowDuplicate=false) {
  const r=await call("/reports","POST",{...data,allowDuplicate});
  if(r.status===201) ids.add(r.data.id);
  return r;
}
async function get(id:number) {
  const r=await call(`/reports/${id}`);
  assert.equal(r.status,200);
  return r.data;
}
async function merge(source:any,target:any) {
  return call(`/reports/${source.id}/merge`,"POST",{targetId:target.id,sourceUpdatedAt:source.updatedAt,targetUpdatedAt:target.updatedAt});
}

try {
  const photos=await Promise.all(["sample-road.jpg","sample-lighting.jpg","sample-repaired.jpg"].map(upload));
  const targetInput=input("target",[photos[0]]);
  const target=await create(targetInput);
  assert.equal(target.status,201);
  const replay=await create(targetInput);
  assert.equal(replay.status,201);
  assert.equal(replay.data.id,target.data.id,"Retry created another report");
  const changed=await create({...targetInput,title:targetInput.title+" changed"});
  assert.equal(changed.status,409,"Changed payload reused a submission key");
  const near=await create(input("nearby",[photos[1]],34.7903,36.81,"lighting"));
  assert.equal(near.status,409,"A nearby issue escaped confirmation");
  const source=await create(input("different issue",[photos[1]],34.7903,36.81,"lighting"),true);
  assert.equal(source.status,201,"Explicit different issue must remain possible");
  const candidates=await call("/reports/duplicates?lat=34.79&lng=36.81&category=roads");
  assert.equal(candidates.status,200);
  assert.equal(candidates.data[0].id,target.data.id);
  assert.ok(candidates.data.find((r:any)=>r.id===source.data.id)?.distance>20,"50 metre range did not extend the old check");

  const votes=await Promise.all(Array.from({length:3},()=>call(`/reports/${source.data.id}/upvote`,"POST",{photos:[photos[0],photos[2]]},a)));
  assert.ok(votes.every(r=>r.status===200));
  let s=await get(source.data.id);
  assert.equal(s.recordedUpvotes,1,"Retries counted the same supporter again");
  assert.equal(s.photos.length,3,"Not all contributed photos were retained/deduplicated");
  await call(`/reports/${source.data.id}/upvote`,"POST",{},b);
  await call(`/reports/${target.data.id}/upvote`,"POST",{},a);
  await call(`/reports/${source.data.id}`,"PATCH",{repairPhotos:[photos[2]]});
  // Add preexisting demo evidence and illustrative support; no user rows are touched.
  const archivedPhotos=Array.from({length:22},(_,i)=>`/images/sample-road.jpg?regression=${marker.split(" ").at(-1)}-${i}`);
  await db.update(reportsTable).set({photos:archivedPhotos,upvotes:9}).where(eq(reportsTable.id,target.data.id));
  await call(`/reports/${target.data.id}/upvote`,"POST",{photos:[photos[0],photos[1]]},a);
  let t=await get(target.data.id);
  assert.equal(t.photos.length,24,"Existing photos were evicted after 20");
  const stale=s;
  await call(`/reports/${source.data.id}`,"PATCH",{status:"scheduled"});
  assert.equal((await merge(stale,t)).status,409,"Stale confirmation was accepted");
  s=await get(source.data.id);
  const combined=await merge(s,t);
  assert.equal(combined.status,200);
  assert.equal(combined.data.status,t.status,"Merge changed target status");
  assert.equal(combined.data.recordedUpvotes,2,"Overlapping supporters were not deduplicated");
  assert.equal(combined.data.demoUpvotes,8,"Illustrative support was lost or called real votes");
  assert.equal(combined.data.photos.length,25);
  assert.ok(combined.data.repairPhotos.includes(photos[2]));
  assert.ok(combined.data.mergedReports.find((r:any)=>r.id===s.id)?.description===s.description);
  const repeat=await merge(s,t);
  assert.equal(repeat.status,200);
  assert.equal(repeat.data.upvotes,combined.data.upvotes,"Repeated merge inflated support");
  const oldLink=await get(s.id);
  assert.equal(oldLink.id,t.id);
  assert.equal(oldLink.redirectedFromId,s.id);
  const active=await call(`/reports?search=${encodeURIComponent(marker)}`);
  assert.ok(!active.data.some((r:any)=>r.id===s.id),"Merged source is still active");
  assert.equal((await call(`/reports/${s.id}/upvote`,"POST",{photos:[photos[2]]},b)).data.id,t.id);
  assert.equal((await call(`/reports/${t.id}`,"DELETE")).status,409,"Deleting combined evidence should be blocked");
  assert.equal((await call(`/reports/${t.id}/merge`,"POST",{targetId:t.id,targetUpdatedAt:t.updatedAt,sourceUpdatedAt:t.updatedAt})).status,400);
  const unauthorized=await call(`/reports/${t.id}/merge`,"POST",{targetId:t.id+1,targetUpdatedAt:t.updatedAt,sourceUpdatedAt:t.updatedAt},a,"user");
  assert.equal(unauthorized.status,403);
  await call(`/reports/${t.id}`,"PATCH",{status:"resolved"});
  const resolvedCandidates=await call("/reports/duplicates?lat=34.79&lng=36.81");
  assert.ok(!resolvedCandidates.data.some((r:any)=>r.id===t.id),"Resolved issue suggested as open duplicate");

  const concurrent=await Promise.all([
    create(input("simultaneous one",[photos[0]],34.795,36.815)),
    create(input("simultaneous two",[photos[1]],34.795,36.815)),
  ]);
  assert.deepEqual(concurrent.map(r=>r.status).sort(),[201,409]);
  // Merging a previously combined target keeps all old aliases and history reachable.
  const final=await create(input("final target",[photos[2]],34.80,36.82),true);
  assert.equal(final.status,201);
  const chain=await merge(await get(t.id),final.data);
  assert.equal(chain.status,200);
  assert.equal((await get(s.id)).id,final.data.id);
  assert.equal(chain.data.mergedReports.length,2);
  console.log("PASS: real multi-photo uploads, 50m ranking, explicit different issue, creation/vote/merge retries, simultaneous submissions, retained >20 photos, supporter deduplication, demo support labeling, stale/self/unauthorized merge guards, old links, resolved exclusion and merge chains.");
} finally {
  if(ids.size) await db.transaction(async tx=>{
    const own=[...ids];
    await tx.delete(reportMergesTable).where(or(inArray(reportMergesTable.sourceId,own),inArray(reportMergesTable.targetId,own)));
    await tx.update(reportsTable).set({mergedIntoId:null}).where(inArray(reportsTable.id,own));
    await tx.delete(reportsTable).where(inArray(reportsTable.id,own));
  });
  await pool.end();
}
