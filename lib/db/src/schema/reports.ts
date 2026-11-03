import { pgTable, serial, text, doublePrecision, integer, boolean, timestamp, primaryKey, index } from "drizzle-orm/pg-core";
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
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("reports_location_idx").on(t.lat,t.lng)]);

export const votesTable = pgTable("report_votes", {
  reportId: integer("report_id").notNull().references(() => reportsTable.id, {onDelete:"cascade"}),
  voter: text("voter").notNull(),
}, (t) => [primaryKey({ columns: [t.reportId,t.voter] })]);

export const insertReportSchema = createInsertSchema(reportsTable).omit({id:true,createdAt:true,updatedAt:true});
export type InsertReport = z.infer<typeof insertReportSchema>;
export type Report = typeof reportsTable.$inferSelect;
