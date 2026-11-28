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

export const acceptInvitationSchema = z.object({
  invitationId: z.string().min(1),
  email: z.email().transform((value) => value.toLowerCase()),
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
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;
export type OnboardingProfileInput = z.infer<typeof onboardingProfileSchema>;
