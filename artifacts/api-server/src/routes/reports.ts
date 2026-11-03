import { Router, type IRouter } from "express";
import { db, reportsTable, votesTable } from "@workspace/db";
import { and, desc, eq, ilike, or, sql, isNull } from "drizzle-orm";
import { createHash } from "node:crypto";
import {
  ListReportsQueryParams, ListReportsResponse, CreateReportBody, CreateReportResponse,
  FindDuplicatesQueryParams, FindDuplicatesResponse, GetReportParams, GetReportResponse,
  UpdateReportParams, UpdateReportBody, UpdateReportResponse,
  DeleteReportParams,
  UpvoteReportParams, UpvoteReportBody, UpvoteReportResponse, GetSummaryResponse,
} from "@workspace/api-zod";
import { voterId, presentReports, nearbyCondition, distanceExpression, validPhoto, canonicalReport } from "../lib/reports";

const router: IRouter = Router();

router.get("/reports", async (req,res) => {
  const p = ListReportsQueryParams.safeParse(req.query);
  if (!p.success) {res.status(400).json({error:"Invalid filters"}); return;}
  const q = p.data;
  if (q.sort === "near" && (q.lat === undefined || q.lng === undefined)) {
    res.status(400).json({error:"Location is required to find nearby reports"}); return;
  }
  const conditions = [
    isNull(reportsTable.mergedIntoId),
    q.city ? eq(reportsTable.city,q.city):undefined,
    q.category ? eq(reportsTable.category,q.category):undefined,
    q.status ? eq(reportsTable.status,q.status):undefined,
    q.search ? or(ilike(reportsTable.title,`%${q.search}%`),ilike(reportsTable.titleAr,`%${q.search}%`),ilike(reportsTable.location,`%${q.search}%`),ilike(reportsTable.locationAr,`%${q.search}%`)):undefined,
  ];
  const order = q.sort === "recent" ? desc(reportsTable.createdAt) :
    q.sort === "near" ? distanceExpression(q.lat!,q.lng!) : desc(reportsTable.upvotes);
  const rows = await db.select().from(reportsTable).where(and(...conditions)).orderBy(order,desc(reportsTable.id)).limit(500);
  res.json(ListReportsResponse.parse(await presentReports(rows,voterId(req,res),q.lat,q.lng)));
});

router.get("/reports/duplicates",async(req,res)=>{
  const p = FindDuplicatesQueryParams.safeParse(req.query);
  if (!p.success || !Number.isFinite(p.data.lat) || !Number.isFinite(p.data.lng)) {res.status(400).json({error:"Valid coordinates required"});return;}
  const {lat,lng,category}=p.data;
  const rows = await db.select().from(reportsTable).where(nearbyCondition(lat,lng))
    .orderBy(sql`case when ${reportsTable.category}=${category ?? ""} then 0 else 1 end`,distanceExpression(lat,lng),desc(reportsTable.upvotes));
  res.json(FindDuplicatesResponse.parse(await presentReports(rows,voterId(req,res),lat,lng)));
});

router.get("/reports/:id",async(req,res)=>{
  const p = GetReportParams.safeParse(req.params);
  if(!p.success){res.status(400).json({error:"Invalid report ID"});return;}
  const report = await canonicalReport(p.data.id);
  if(!report){res.status(404).json({error:"Report not found"});return;}
  res.json(GetReportResponse.parse({
    ...(await presentReports([report],voterId(req,res)))[0],
    ...(report.id!==p.data.id ? {redirectedFromId:p.data.id}:{}),
  }));
});

router.post("/reports",async(req,res)=>{
  if(!req.isAuthenticated()){res.status(401).json({error:"Please sign in to submit photos and reports"});return;}
  const p = CreateReportBody.safeParse(req.body);
  if(!p.success){res.status(400).json({error:p.error.message});return;}
  const {allowDuplicate,idempotencyKey, ...input} = p.data;
  if(!input.photos.every(validPhoto)){res.status(400).json({error:"Upload photos before submitting"});return;}
  const voter = voterId(req,res);
  const fingerprint=createHash("sha256").update(JSON.stringify({voter,input})).digest("hex");
  const result = await db.transaction(async(tx)=>{
    // Serialize creation to make duplicate detection and insertion atomic.
    await tx.execute(sql`select pg_advisory_xact_lock(9264137)`);
    const [prior] = await tx.select().from(reportsTable).where(eq(reportsTable.creationKey,idempotencyKey));
    if(prior) return prior.creationFingerprint===fingerprint
      ? {report:await canonicalReport(prior.id,tx)} : {conflict:true};
    if(!allowDuplicate){
      const duplicates = await tx.select().from(reportsTable).where(nearbyCondition(input.lat,input.lng))
        .orderBy(sql`case when ${reportsTable.category}=${input.category} then 0 else 1 end`,distanceExpression(input.lat,input.lng));
      if(duplicates.length) return {duplicates};
    }
    const arabic = /[\u0600-\u06ff]/.test(input.title);
    const [report] = await tx.insert(reportsTable).values({
      ...input,
      creationKey:idempotencyKey,creationFingerprint:fingerprint,
      titleAr:input.titleAr || (arabic ? input.title : ""),
      descriptionAr:arabic ? input.description || "" : "",
      locationAr:/[\u0600-\u06ff]/.test(input.location) ? input.location : "",
    }).returning();
    return {report};
  });
  if(result.conflict){res.status(409).json({error:"This submission key was already used for different data. Please start a new submission."});return;}
  if(result.duplicates){
    res.status(409).json({error:"A nearby issue has already been reported",duplicates:await presentReports(result.duplicates,voter,input.lat,input.lng)});return;
  }
  res.status(201).json(CreateReportResponse.parse((await presentReports([result.report!],voter))[0]));
});

router.post("/reports/:id/upvote",async(req,res)=>{
  const p=UpvoteReportParams.safeParse(req.params);
  const body=UpvoteReportBody.safeParse(req.body ?? {});
  if(!p.success || !body.success){res.status(400).json({error:"Invalid vote"});return;}
  const incoming=[...new Set([...(body.data.photos ?? []),...(body.data.photo ? [body.data.photo]:[])])];
  if(incoming.length && (!req.isAuthenticated() || incoming.some(photo=>!validPhoto(photo)))){res.status(400).json({error:"Sign in and upload photos first"});return;}
  const voter=voterId(req,res);
  const result=await db.transaction(async(tx)=>{
    await tx.execute(sql`select pg_advisory_xact_lock(9264137)`);
    const report = await canonicalReport(p.data.id,tx);
    if(!report) return {missing:true};
    const inserted=await tx.insert(votesTable).values({reportId:report.id,voter}).onConflictDoNothing().returning();
    const photos=[...new Set([...report.photos,...incoming])];
    const [updated]=await tx.update(reportsTable).set({
      upvotes:report.upvotes+(inserted.length?1:0),photos,updatedAt:new Date(),
    }).where(eq(reportsTable.id,report.id)).returning();
    return {report:updated};
  });
  if(result.missing){res.status(404).json({error:"Report not found"});return;}
  res.json(UpvoteReportResponse.parse((await presentReports([result.report!],voter))[0]));
});

// Deliberately public demo management, as requested. This is NOT authorization.
router.patch("/reports/:id",async(req,res)=>{
  if(req.cookies?.fs_demo_role !== "admin"){res.status(403).json({error:"Switch to demo admin to manage reports"});return;}
  const p=UpdateReportParams.safeParse(req.params);
  const body=UpdateReportBody.safeParse(req.body);
  if(!p.success || !body.success || !Object.keys(body.data).length){res.status(400).json({error:"Invalid report update"});return;}
  const result = await db.transaction(async(tx)=>{
    await tx.execute(sql`select pg_advisory_xact_lock(9264137)`);
    const existing = await canonicalReport(p.data.id,tx);
    if(!existing) return {missing:true};
    // Saved sample images and historic proof are not new uploads. Status changes
    // never clear photos; concurrent proof additions are merged under the row lock.
    const incoming = body.data.repairPhotos;
    if(incoming?.some(photo=>!existing.repairPhotos.includes(photo) && !validPhoto(photo))) return {invalid:true};
    const repairPhotos = incoming ? [...new Set([...existing.repairPhotos,...incoming])] : existing.repairPhotos;
    const [report] = await tx.update(reportsTable).set({
      ...body.data,repairPhotos,updatedAt:new Date(),
    }).where(eq(reportsTable.id,existing.id)).returning();
    return {report};
  });
  if(result.missing){res.status(404).json({error:"Report not found"});return;}
  if(result.invalid){res.status(400).json({error:"Upload new repair photos first"});return;}
  res.json(UpdateReportResponse.parse((await presentReports([result.report!],voterId(req,res)))[0]));
});

router.delete("/reports/:id",async(req,res)=>{
  if(req.cookies?.fs_demo_role !== "admin"){res.status(403).json({error:"Switch to demo admin to delete reports"});return;}
  const p=DeleteReportParams.safeParse(req.params);
  if(!p.success){res.status(400).json({error:"Invalid report ID"});return;}
  // Associated votes are removed by the database foreign-key cascade.
  const outcome=await db.transaction(async tx=>{
    await tx.execute(sql`select pg_advisory_xact_lock(9264137)`);
    const [row]=await tx.select().from(reportsTable).where(eq(reportsTable.id,p.data.id));
    if(!row) return "missing";
    const children=await tx.select({id:reportsTable.id}).from(reportsTable).where(eq(reportsTable.mergedIntoId,row.id)).limit(1);
    // Merge provenance is intentionally retained instead of cascading it away.
    if(row.mergedIntoId || children.length) return "merged";
    await tx.delete(reportsTable).where(eq(reportsTable.id,row.id));
    return "deleted";
  });
  if(outcome==="missing"){res.status(404).json({error:"Report not found"});return;}
  if(outcome==="merged"){res.status(409).json({error:"Merged reports are retained to preserve original evidence and working links."});return;}
  res.sendStatus(204);
});

router.get("/summary",async(_req,res)=>{
  const [row]=await db.select({
    total:sql<number>`count(*)::int`,
    open:sql<number>`count(*) filter (where status in ('pending','scheduled'))::int`,
    inProgress:sql<number>`count(*) filter (where status='in_progress')::int`,
    resolved:sql<number>`count(*) filter (where status='resolved')::int`,
    upvotes:sql<number>`coalesce(sum(upvotes),0)::int`,
  }).from(reportsTable).where(isNull(reportsTable.mergedIntoId));
  res.json(GetSummaryResponse.parse(row));
});

export default router;
