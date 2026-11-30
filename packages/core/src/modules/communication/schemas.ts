import { z } from "zod";

export const ANNOUNCEMENT_TARGETS = ["all", "department", "person"] as const;
export const DELIVERY_CHANNELS = ["in_app", "whatsapp", "push", "email"] as const;
export const DELIVERY_STATUSES = ["pending", "sent", "failed"] as const;

export const announcementTargetSchema = z.enum(ANNOUNCEMENT_TARGETS);
export const deliveryChannelSchema = z.enum(DELIVERY_CHANNELS);
export const deliveryStatusSchema = z.enum(DELIVERY_STATUSES);

/** Each channel is an explicit opt-in; in-app delivery is the default for new compositions. */
export const channelsSchema = z.object({
  sendInApp: z.boolean().default(false),
  sendWhatsApp: z.boolean().default(false),
  sendPush: z.boolean().default(false),
  sendEmail: z.boolean().default(false),
});

export const listNotificationsSchema = z.object({
  unreadOnly: z.boolean().optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const markReadSchema = z.object({
  notificationId: z.string().min(1),
});

export const markAllReadSchema = z.object({});

export const announcementSchema = z
  .object({
    title: z.string().trim().min(1).max(160),
    body: z.string().trim().min(1).max(5000),
    target: announcementTargetSchema,
    departmentId: z.string().min(1).optional(),
    personId: z.string().min(1).optional(),
    channels: channelsSchema.default({
    sendInApp: true,
    sendWhatsApp: false,
    sendPush: false,
    sendEmail: false,
  }),
  })
  .superRefine((value, ctx) => {
    if (value.target === "department" && !value.departmentId) {
      ctx.addIssue({
        code: "custom",
        path: ["departmentId"],
        message: "departmentId is required when targeting a department.",
      });
    }
    if (value.target === "person" && !value.personId) {
      ctx.addIssue({
        code: "custom",
        path: ["personId"],
        message: "personId is required when targeting a person.",
      });
    }
    if (!Object.values(value.channels).some(Boolean)) {
      ctx.addIssue({
        code: "custom",
        path: ["channels"],
        message: "Select at least one delivery channel.",
      });
    }
  });

export const messageTemplateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(5000),
  channels: channelsSchema.default({
    sendInApp: true,
    sendWhatsApp: false,
    sendPush: false,
    sendEmail: false,
  }),
});

export const listTemplatesSchema = z.object({
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const listDeliveryLogsSchema = z.object({
  status: deliveryStatusSchema.optional(),
  channel: deliveryChannelSchema.optional(),
  announcementId: z.string().min(1).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const listWhatsappLogsSchema = z.object({
  status: z.string().trim().max(40).optional(),
  type: z.string().trim().max(40).optional(),
  search: z.string().trim().max(120).optional(),
  batchId: z.string().trim().min(1).max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const deliveryIdSchema = z.string().min(1);
export const templateIdSchema = z.string().min(1);
export const retryDeliverySchema = z.object({
  deliveryId: deliveryIdSchema,
});

export type AnnouncementTarget = z.infer<typeof announcementTargetSchema>;
export type DeliveryChannel = z.infer<typeof deliveryChannelSchema>;
export type DeliveryStatus = z.infer<typeof deliveryStatusSchema>;
export type ChannelsInput = z.infer<typeof channelsSchema>;
export type AnnouncementInput = z.input<typeof announcementSchema>;
export type AnnouncementData = z.infer<typeof announcementSchema>;
export type MessageTemplateInput = z.input<typeof messageTemplateSchema>;
export type MessageTemplateData = z.infer<typeof messageTemplateSchema>;
export type ListNotificationsInput = z.infer<typeof listNotificationsSchema>;
export type ListTemplatesInput = z.infer<typeof listTemplatesSchema>;
export type ListDeliveryLogsInput = z.infer<typeof listDeliveryLogsSchema>;
