import { pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const earlyAccessTable = pgTable("early_access_signups", {
  id: serial("id").primaryKey(),
  email: text("email").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("early_access_email_idx").on(table.email)]);
