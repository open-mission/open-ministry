import "server-only";

import { and, eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import type {
  ChannelMessage,
  MailerPort,
  PushPort,
  WhatsappPort,
  WorkflowPort,
} from "@openministry/core";

import { sendTransactionalEmail } from "@/lib/email/service";
import { sendEvolutionTextMessage } from "@/lib/evolution-api";
import { getOrganizationEvolutionConfig } from "@/lib/notification-service";
import { sendWebPushToUser } from "@/lib/push-notifications";

/**
 * Host channel implementations for the core ports.
 *
 * Secrets stay inside the existing host services: Evolution credentials are
 * decrypted there, Brevo/VAPID keys are only read from env there, and no
 * credential is logged or returned through a port. Every sender fails closed
 * when its provider is not configured: it simply delivers nothing instead of
 * throwing. Real provider failures still throw so the core can record a
 * `failed` delivery log.
 */

function uniqueRecipients(message: ChannelMessage): readonly string[] {
  return [...new Set(message.recipientUserIds)];
}

export function createHostMailer(): MailerPort {
  return {
    async send(message) {
      const recipientUserIds = uniqueRecipients(message);
      if (recipientUserIds.length === 0) return;
      // Fail closed: never attempt a provider call without credentials.
      if (!process.env.BREVO_API_KEY && !process.env.BREVO_API) return;

      const contacts = await db
        .select({
          email: schema.user.email,
          name: schema.user.name,
        })
        .from(schema.user)
        .innerJoin(
          schema.member,
          and(
            eq(schema.member.userId, schema.user.id),
            eq(schema.member.organizationId, message.organizationId),
          ),
        )
        .where(
          and(
            eq(schema.member.organizationId, message.organizationId),
            inArray(schema.user.id, [...recipientUserIds]),
          ),
        );
      for (const contact of contacts) {
        const result = await sendTransactionalEmail({
          type: "announcement",
          to: { email: contact.email, name: contact.name },
          organizationId: message.organizationId,
          subject: message.title,
          data: { title: message.title, body: message.body },
        });
        if (!result.ok) {
          throw new Error(result.error ?? "Falha no envio de e-mail.");
        }
      }
    },
  };
}

export function createHostWhatsapp(): WhatsappPort {
  return {
    async send(message) {
      const recipientUserIds = uniqueRecipients(message);
      if (recipientUserIds.length === 0) return;
      // The host resolves/decrypts the tenant's Evolution config or returns
      // null when the channel is disabled — no secret crosses this boundary.
      const { config } = await getOrganizationEvolutionConfig(message.organizationId);
      if (!config) return;

      const contacts = await db
        .select({
          personPhone: schema.person.phone,
          userPhone: schema.user.phone,
        })
        .from(schema.user)
        .innerJoin(
          schema.member,
          and(
            eq(schema.member.userId, schema.user.id),
            eq(schema.member.organizationId, message.organizationId),
          ),
        )
        .leftJoin(
          schema.person,
          and(
            eq(schema.person.organizationId, message.organizationId),
            eq(schema.person.userId, schema.user.id),
          ),
        )
        .where(
          and(
            eq(schema.member.organizationId, message.organizationId),
            inArray(schema.user.id, [...recipientUserIds]),
          ),
        );
      const text = `*${message.title}*\n\n${message.body}`;
      for (const contact of contacts) {
        const phone = contact.personPhone ?? contact.userPhone;
        if (!phone) continue;
        const result = await sendEvolutionTextMessage({ config, to: phone, text });
        if (!result.ok) {
          throw new Error(result.error ?? "Falha no envio de WhatsApp.");
        }
      }
    },
  };
}

export function createHostPush(): PushPort {
  return {
    async send(message) {
      const recipientUserIds = uniqueRecipients(message);
      if (recipientUserIds.length === 0) return;
      for (const userId of recipientUserIds) {
        try {
          // sendWebPushToUser resolves VAPID/OneSignal itself and no-ops when
          // no provider is configured; swallow unexpected failures so an API
          // announcement never fails because a push provider is unavailable.
          await sendWebPushToUser(userId, {
            title: message.title,
            body: message.body,
            url: "/notifications",
          });
        } catch {
          // Fail closed: no push delivered, no error surfaced to the caller.
        }
      }
    },
  };
}

/**
 * The host's announcement workflow is triggered by its own action layer with a
 * richer payload (jobId, actorId, targetType, title/body, ...). Core's generic
 * trigger only carries an announcement id and channel flags; forwarding it
 * here would duplicate the deliveries already performed by the mailer,
 * WhatsApp and push ports. Intentionally a safe no-op.
 */
export function createHostWorkflow(): WorkflowPort {
  return {
    async trigger() {},
  };
}

export function createHostChannels() {
  return {
    mailer: createHostMailer(),
    whatsapp: createHostWhatsapp(),
    push: createHostPush(),
    workflow: createHostWorkflow(),
  };
}
