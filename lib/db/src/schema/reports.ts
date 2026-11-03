import { pgTable, serial, text, doublePrecision, integer, boolean, timestamp, primaryKey, index, uniqueIndex, type AnyPgColumn } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const reportsTable = pgTable("reports", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  titleAr: text("title_ar").notNull().default(""),
  description: text("description").notNull().default(""),
  descriptionAr: text("description_ar").notNull().default(""),
  category: text("category").notNull(),
  city: text("city").notNull(),
  location: text("location").notNull(),
  locationAr: text("location_ar").notNull().default(""),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  status: text("status").notNull().default("pending"),
  upvotes: integer("upvotes").notNull().default(0),
  photos: text("photos").array().notNull().default([]),
  repairPhotos: text("repair_photos").array().notNull().default([]),
  urgent: boolean("urgent").notNull().default(false),
  mergedIntoId: integer("merged_into_id").references((): AnyPgColumn => reportsTable.id, {onDelete:"restrict"}),
  mergedAt: timestamp("merged_at", {withTimezone:true}),
  creationKey: text("creation_key"),
  creationFingerprint: text("creation_fingerprint"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("reports_location_idx").on(t.lat,t.lng), uniqueIndex("reports_creation_key_idx").on(t.creationKey)]);

export const votesTable = pgTable("report_votes", {
  reportId: integer("report_id").notNull().references(() => reportsTable.id, {onDelete:"cascade"}),
  voter: text("voter").notNull(),
}, (t) => [primaryKey({ columns: [t.reportId,t.voter] })]);

export const reportMergesTable = pgTable("report_merges", {
  id: serial("id").primaryKey(),
  sourceId: integer("source_id").notNull().unique().references(() => reportsTable.id,{onDelete:"restrict"}),
  targetId: integer("target_id").notNull().references(() => reportsTable.id,{onDelete:"restrict"}),
  createdAt: timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
});

export const insertReportSchema = createInsertSchema(reportsTable).omit({id:true,createdAt:true,updatedAt:true});
export type InsertReport = z.infer<typeof insertReportSchema>;
export type Report = typeof reportsTable.$inferSelect;
