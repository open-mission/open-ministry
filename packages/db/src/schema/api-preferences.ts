import { boolean, pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { user } from "./auth";

/** Preferências pessoais da API v1, persistidas por usuário. */
export const userApiPreference = pgTable("user_api_preference", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  theme: text("theme").default("system").notNull(),
  locale: text("locale").default("pt-BR").notNull(),
  emailNotifications: boolean("email_notifications").default(true).notNull(),
  whatsappNotifications: boolean("whatsapp_notifications").default(true).notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
