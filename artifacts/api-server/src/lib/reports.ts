import { db, reportsTable, votesTable, type Report } from "@workspace/db";
import { and, eq, ne, sql, isNull, inArray } from "drizzle-orm";
import type { Request, Response } from "express";
import { randomUUID } from "node:crypto";

export function voterId(req: Request, res: Response): string {
  if (req.isAuthenticated() && !req.user.id.startsWith("demo-")) return `user:${req.user.id}`;
  const existing = req.cookies?.fixsyria_voter;
  if (typeof existing === "string" && /^[a-f0-9-]{36}$/.test(existing)) return existing;
  const id = randomUUID();
  res.cookie("fixsyria_voter", id, {httpOnly:true, sameSite:"lax", secure:true, maxAge:31536000000, path:"/"});
  return id;
}

export function distanceExpression(lat: number, lng: number) {
  return sql<number>`6371000 * 2 * asin(sqrt(least(1.0,
    power(sin(radians(${reportsTable.lat} - ${lat}) / 2), 2) +
    cos(radians(${lat})) * cos(radians(${reportsTable.lat})) *
    power(sin(radians(${reportsTable.lng} - ${lng}) / 2), 2)
  )))`;
}

export function nearbyCondition(lat: number, lng: number) {
  return and(
    isNull(reportsTable.mergedIntoId),
    ne(reportsTable.status, "resolved"),
    sql`${reportsTable.lat} between ${lat - 0.0005} and ${lat + 0.0005}`,
    sql`${reportsTable.lng} between ${lng - 0.0007} and ${lng + 0.0007}`,
    sql`${distanceExpression(lat,lng)} <= 50`
  );
}

export type ReportTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Call under the shared write lock for mutations, so merges cannot race a write. */
export async function canonicalReport(id: number, tx: ReportTransaction | typeof db = db): Promise<Report | undefined> {
  const visited = new Set<number>();
  let current = id;
  while(!visited.has(current)) {
    visited.add(current);
    const [row] = await tx.select().from(reportsTable).where(eq(reportsTable.id,current));
    if(!row || !row.mergedIntoId) return row;
    current = row.mergedIntoId;
  }
  throw new Error("Invalid report merge cycle");
}

export async function presentReports(rows: Report[], voter: string, lat?: number, lng?: number) {
  if(!rows.length) return [];
  const votes = await db.select({id:votesTable.reportId}).from(votesTable).where(eq(votesTable.voter,voter));
  const voted = new Set(votes.map(v=>v.id));
  const ids = rows.map(r=>r.id);
  const counts = await db.select({id:votesTable.reportId,count:sql<number>`count(*)::int`})
    .from(votesTable).where(inArray(votesTable.reportId,ids)).groupBy(votesTable.reportId);
  const countById = new Map(counts.map(r=>[r.id,r.count]));
  const archived = await db.select().from(reportsTable).where(inArray(reportsTable.mergedIntoId,ids));
  return rows.map(row => {
    const {creationKey,creationFingerprint,mergedIntoId,mergedAt,...fields} = row;
    return ({
    ...fields,
    createdAt:row.createdAt.toISOString(),
    updatedAt:row.updatedAt.toISOString(),
    voted:voted.has(row.id),
    recordedUpvotes:countById.get(row.id) ?? 0,
    demoUpvotes:Math.max(0,row.upvotes-(countById.get(row.id) ?? 0)),
    mergedReports:archived.filter(source=>source.mergedIntoId===row.id).map(source=>({
      id:source.id,title:source.title,titleAr:source.titleAr,description:source.description,descriptionAr:source.descriptionAr,
      city:source.city,category:source.category,
      location:source.location,locationAr:source.locationAr,lat:source.lat,lng:source.lng,status:source.status,
      photos:source.photos,repairPhotos:source.repairPhotos,createdAt:source.createdAt.toISOString(),mergedAt:source.mergedAt!.toISOString(),
    })),
    ...(lat !== undefined && lng !== undefined ? {distance:haversine(lat,lng,row.lat,row.lng)} : {}),
  });});
}

function haversine(lat:number,lng:number,a:number,b:number) {
  const r = Math.PI/180;
  const h = Math.sin((a-lat)*r/2)**2 + Math.cos(lat*r)*Math.cos(a*r)*Math.sin((b-lng)*r/2)**2;
  return 6371000*2*Math.asin(Math.sqrt(Math.min(1,h)));
}

// App Storage object paths carry no extension; local-disk uploads keep one so the
// browser gets the right content type. Both forms refer to a real uploaded photo.
export function validPhoto(path:string) {
  return /^\/api\/storage\/objects\/uploads\/[a-f0-9-]+(\.(png|jpe?g|webp|gif|svg|mp4))?$/.test(path);
}
