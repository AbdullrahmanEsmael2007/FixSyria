import { db, reportsTable, votesTable, type Report } from "@workspace/db";
import { and, eq, ne, sql } from "drizzle-orm";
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
    ne(reportsTable.status, "resolved"),
    sql`${reportsTable.lat} between ${lat - 0.0002} and ${lat + 0.0002}`,
    sql`${reportsTable.lng} between ${lng - 0.0003} and ${lng + 0.0003}`,
    sql`${distanceExpression(lat,lng)} <= 20`
  );
}

export async function presentReports(rows: Report[], voter: string, lat?: number, lng?: number) {
  const votes = await db.select({id:votesTable.reportId}).from(votesTable).where(eq(votesTable.voter,voter));
  const voted = new Set(votes.map(v=>v.id));
  return rows.map(row => ({
    ...row,
    createdAt:row.createdAt.toISOString(),
    updatedAt:row.updatedAt.toISOString(),
    voted:voted.has(row.id),
    ...(lat !== undefined && lng !== undefined ? {distance:haversine(lat,lng,row.lat,row.lng)} : {}),
  }));
}

function haversine(lat:number,lng:number,a:number,b:number) {
  const r = Math.PI/180;
  const h = Math.sin((a-lat)*r/2)**2 + Math.cos(lat*r)*Math.cos(a*r)*Math.sin((b-lng)*r/2)**2;
  return 6371000*2*Math.asin(Math.sqrt(Math.min(1,h)));
}

export function validPhoto(path:string) {
  return /^\/api\/storage\/objects\/uploads\/[a-f0-9-]+$/.test(path);
}
