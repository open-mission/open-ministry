import {
  acceptInvitation,
  cancelInvitation,
  completeOnboardingTour,
  createInvitation,
  createInvitationSchema,
  listInvitations,
  onboardingProfileSchema,
  resendInvitation,
  saveOnboardingProfile,
  type AppDeps,
} from "@openministry/core";
import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { enforceRateLimit } from "../middleware/rate-limit";
import { requireIdentity, requireTenant } from "../middleware/auth";
import { data, invitationSchema } from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

const idParam = z.object({ id: z.string().min(1) });
const saved = z.object({ saved: z.boolean() });

export function registerIdentityRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: AppDeps,
  options: ApiOptions,
): void {
  app.openapi(
    createRoute({
      method: "get",
      path: "/invitations",
      tags: ["Identity"],
      summary: "List pending invitations of the active organization",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      responses: {
        200: { description: "Invitations", content: jsonContent(data(z.array(invitationSchema))) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      return c.json({ data: await listInvitations(deps, actor) });
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/invitations",
      tags: ["Identity"],
      summary: "Invite a member (admin only, 7 day expiry)",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      request: { body: { content: jsonContent(createInvitationSchema), required: true } },
      responses: {
        201: { description: "Invitation created", content: jsonContent(data(invitationSchema)) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      await enforceRateLimit(deps, actor, "invitation:create", 5, 60);
      const input = createInvitationSchema.parse(await c.req.json());
      const invitation = await createInvitation(deps, actor, input);
      return c.json({ data: invitation }, 201);
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/invitations/{id}/accept",
      tags: ["Identity"],
      summary: "Accept an invitation addressed to the current user",
      security: dualSecurity,
      middleware: [requireIdentity(options)],
      request: {
        params: idParam,
        body: {
          content: jsonContent(z.object({ email: z.email() })),
          required: true,
        },
      },
      responses: {
        200: { description: "Invitation accepted", content: jsonContent(data(z.object({
          organizationId: z.string(),
          role: z.enum(["member", "admin"]),
        }))) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      await enforceRateLimit(deps, actor, "invitation:accept", 10, 60);
      const id = c.req.param("id");
      const { email } = z.object({ email: z.email() }).parse(await c.req.json());
      const result = await acceptInvitation(deps, actor, { invitationId: id, email });
      return c.json({ data: result });
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/invitations/{id}/cancel",
      tags: ["Identity"],
      summary: "Cancel a pending invitation",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      request: { params: idParam },
      responses: {
        200: { description: "Invitation canceled", content: jsonContent(data(z.object({ id: z.string() }))) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      return c.json({ data: await cancelInvitation(deps, actor, c.req.param("id")) });
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/invitations/{id}/resend",
      tags: ["Identity"],
      summary: "Resend an invitation and renew its 7 day expiry",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      request: { params: idParam },
      responses: {
        200: {
          description: "Invitation resent",
          content: jsonContent(data(z.object({ id: z.string(), expiresAt: z.iso.datetime() }))),
        },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      await enforceRateLimit(deps, actor, "invitation:resend", 5, 60);
      return c.json({ data: await resendInvitation(deps, actor, c.req.param("id")) });
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/onboarding/profile",
      tags: ["Identity"],
      summary: "Save onboarding profile information",
      security: dualSecurity,
      middleware: [requireIdentity(options)],
      request: { body: { content: jsonContent(onboardingProfileSchema), required: true } },
      responses: {
        200: { description: "Saved", content: jsonContent(data(saved)) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      const input = onboardingProfileSchema.parse(await c.req.json());
      return c.json({ data: await saveOnboardingProfile(deps, actor, input) });
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/onboarding/tour",
      tags: ["Identity"],
      summary: "Mark the onboarding tour as completed",
      security: dualSecurity,
      middleware: [requireIdentity(options)],
      responses: {
        200: {
          description: "Completed",
          content: jsonContent(data(z.object({ tourCompleted: z.literal(true) }))),
        },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      return c.json({ data: await completeOnboardingTour(deps, actor) });
    },
  );
}
