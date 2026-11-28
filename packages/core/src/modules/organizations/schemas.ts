import { z } from "zod";
import { moduleKeySchema } from "../permissions/schemas";

export const updateChurchSettingsSchema = z.object({
  name: z.string().min(1).max(120),
  slug: z
    .string()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase and hyphenated.")
    .optional(),
});

export const userPreferencesSchema = z.object({
  theme: z.enum(["system", "light", "dark"]),
  locale: z.enum(["pt-BR", "en"]),
  emailNotifications: z.boolean(),
  whatsappNotifications: z.boolean(),
});

export const moduleToggleSchema = z.object({
  moduleKey: moduleKeySchema,
  enabled: z.boolean(),
});

export type UpdateChurchSettingsInput = z.infer<typeof updateChurchSettingsSchema>;
export type UserPreferencesInput = z.infer<typeof userPreferencesSchema>;
export type ModuleToggleInput = z.infer<typeof moduleToggleSchema>;
