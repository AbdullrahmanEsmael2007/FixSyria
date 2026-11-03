import { Router, type IRouter } from "express";
import { db, reportsTable, votesTable, reportMergesTable } from "@workspace/db";
import { eq, inArray, sql, asc, count } from "drizzle-orm";
import { MergeReportParams, MergeReportBody, MergeReportResponse } from "@workspace/api-zod";
import { presentReports, voterId, canonicalReport } from "../lib/reports";

const router: IRouter = Router();

router.post("/reports/:id/merge",async(req,res)=>{
  if(req.cookies?.fs_demo_role !== "admin"){res.status(403).json({error:"Use Manage to merge reports"});return;}
  const p=MergeReportParams.safeParse(req.params);
  const body=MergeReportBody.safeParse(req.body);
  if(!p.success || !body.success || p.data.id===body.data.targetId){res.status(400).json({error:"Select two different reports"});return;}
  const sourceId=p.data.id, targetId=body.data.targetId;
  const result=await db.transaction(async tx=>{
    await tx.execute(sql`select pg_advisory_xact_lock(9264137)`);
    const rows=await tx.select().from(reportsTable).where(inArray(reportsTable.id,[sourceId,targetId])).orderBy(asc(reportsTable.id)).for("update");
    const source=rows.find(r=>r.id===sourceId), target=rows.find(r=>r.id===targetId);
    if(!source || !target) return {missing:true};
    // An identical retried merge returns the same destination, with no new audit or votes.
    if(source.mergedIntoId) {
      const canonical=await canonicalReport(source.id,tx);
      return canonical?.id === targetId ? {report:canonical} : {conflict:true};
    }
    if(target.mergedIntoId || source.updatedAt.toISOString()!==body.data.sourceUpdatedAt ||
      target.updatedAt.toISOString()!==body.data.targetUpdatedAt) return {conflict:true};
    const sourceVotes=await tx.select().from(votesTable).where(eq(votesTable.reportId,sourceId));
    const [targetCount]=await tx.select({n:count()}).from(votesTable).where(eq(votesTable.reportId,targetId));
    const illustrative = Math.max(0,target.upvotes-targetCount.n)+Math.max(0,source.upvotes-sourceVotes.length);
    if(sourceVotes.length) await tx.insert(votesTable).values(sourceVotes.map(v=>({reportId:targetId,voter:v.voter}))).onConflictDoNothing();
    const [combinedCount]=await tx.select({n:count()}).from(votesTable).where(eq(votesTable.reportId,targetId));
    const now=new Date();
    const [combined]=await tx.update(reportsTable).set({
      photos:[...new Set([...target.photos,...source.photos])],
      repairPhotos:[...new Set([...target.repairPhotos,...source.repairPhotos])],
      urgent:target.urgent || source.urgent,
      upvotes:illustrative+combinedCount.n,updatedAt:now,
    }).where(eq(reportsTable.id,targetId)).returning();
    await tx.update(reportsTable).set({mergedIntoId:targetId,mergedAt:now})
      .where(eq(reportsTable.id,sourceId));
    // Flatten redirects for prior merged sources; their original merge timestamps stay intact.
    await tx.update(reportsTable).set({mergedIntoId:targetId}).where(eq(reportsTable.mergedIntoId,sourceId));
    await tx.insert(reportMergesTable).values({sourceId,targetId});
    return {report:combined};
  });
  if(result.missing){res.status(404).json({error:"A report no longer exists"});return;}
  if(result.conflict){res.status(409).json({error:"A report changed or was merged. Refresh and review both reports before confirming."});return;}
  res.json(MergeReportResponse.parse((await presentReports([result.report!],voterId(req,res)))[0]));
});

export default router;
