import { z } from "zod";
import { organizationRoleSchema } from "../permissions/schemas";

export { organizationRoleSchema };

export const invitationRoleSchema = z.enum(["member", "admin"]);
export const invitationStatusSchema = z.enum(["pending", "accepted", "canceled", "expired"]);

export const createInvitationSchema = z.object({
  organizationId: z.string().min(1),
  email: z.email().transform((value) => value.toLowerCase()),
  role: invitationRoleSchema,
});

export const switchOrganizationSchema = z.object({
  organizationId: z.string().min(1),
});

export const onboardingProfileSchema = z.object({
  phone: z
    .string()
    .min(8)
    .max(24)
    .refine((value) => {
      const digits = value.replace(/\D/g, "");
      const national = digits.startsWith("55") ? digits.slice(2) : digits;
      return national.length >= 10 && national.length <= 11 && /^[1-9]\d$/.test(national.slice(0, 2));
    }, "Invalid Brazilian phone number."),
  birthday: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Birthday must be YYYY-MM-DD.")
    .refine((value) => !Number.isNaN(Date.parse(value)) && Date.parse(value) <= Date.now(), "Birthday must be in the past."),
});

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
export type OnboardingProfileInput = z.infer<typeof onboardingProfileSchema>;

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    username: z
      .string()
      .trim()
      .transform((value) => value.replace(/^@/, "").toLowerCase())
      .pipe(
        z
          .string()
          .regex(/^$|^[a-z0-9._-]{3,30}$/, "Username must be 3-30 chars (a-z, 0-9, . _ -)."),
      )
      .nullable()
      .optional(),
    birthday: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Birthday must be YYYY-MM-DD.")
      .nullable()
      .optional(),
    phone: z.string().trim().max(20).nullable().optional(),
    image: z.string().trim().url().max(500).nullable().optional(),
  })
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    { message: "Informe ao menos um campo para atualizar." },
  );

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
