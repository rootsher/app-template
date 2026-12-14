import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

// Example table. Replace it with your own.
export const notes = pgTable("notes", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
