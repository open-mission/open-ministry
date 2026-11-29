import { z } from "@hono/zod-openapi";

export const errorResponseSchema = z
  .object({
    error: z.object({
      code: z.string().openapi({ example: "FORBIDDEN" }),
      message: z.string().openapi({ example: "You do not have access to this resource." }),
      details: z.record(z.string(), z.unknown()).optional(),
      requestId: z.string().openapi({ example: "01J9Z..." }),
    }),
  })
  .openapi("ErrorResponse");

export const pageMetaSchema = z
  .object({
    page: z.number().int(),
    limit: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
    hasNext: z.boolean(),
  })
  .openapi("PageMeta");

export const paginatedEnvelope = <T extends z.ZodType>(item: T) =>
  z.object({ data: z.array(item), meta: pageMetaSchema }).openapi(`Paginated${item.description || "Items"}`);

/** Runtime schema drives the OpenAPI spec; the boundary type stays loose so use-case DTOs (readonly arrays, branded literals) can be serialized directly. */
export const jsonContent = <T extends z.ZodType>(schema: T): { "application/json": { schema: z.ZodTypeAny } } => ({
  "application/json": { schema },
});

export const errorResponses = {
  400: { description: "Validation failed", content: jsonContent(errorResponseSchema) },
  401: { description: "Authentication required", content: jsonContent(errorResponseSchema) },
  403: { description: "Forbidden", content: jsonContent(errorResponseSchema) },
  404: { description: "Not found", content: jsonContent(errorResponseSchema) },
  409: { description: "Conflict or missing active organization", content: jsonContent(errorResponseSchema) },
  410: { description: "Expired resource", content: jsonContent(errorResponseSchema) },
  429: { description: "Rate limited", content: jsonContent(errorResponseSchema) },
  500: { description: "Internal error", content: jsonContent(errorResponseSchema) },
} as const;

export const dualSecurity: Array<Record<string, string[]>> = [
  { SessionCookie: [] },
  { HttpBearer: [] },
  { ApiKeyAuth: [] },
];

export const tags = [
  { name: "Identity", description: "Session, active organization, invitations and onboarding" },
  { name: "Permissions", description: "RBAC catalog and effective permissions" },
  { name: "Settings", description: "Church profile, user preferences and active modules" },
  { name: "People", description: "People directory, ministerial profile and restricted pastoral care" },
  { name: "Departments", description: "Ministries, leadership, rehearsals toggle and experience levels" },
  { name: "Availability", description: "Weekly grid, date exceptions and aggregated scheduling view" },
  { name: "Events", description: "Events, services, calendar window and recurrence handling" },
  { name: "Schedules", description: "Volunteer assignments, one-touch responses and substitutions" },
  { name: "Plans", description: "Worship plan builder, templates, public share and PDF jobs" },
  { name: "Rehearsals", description: "Department rehearsals and attendance" },
  { name: "Songs", description: "Worship catalog, chords, arrangements and stage/offline payloads" },
  { name: "Communication", description: "Inbox, announcements, templates and delivery logs" },
  { name: "Tasks", description: "Personal, department and organization tasks with audit" },
  { name: "Bible", description: "Verse of the day" },
  { name: "Jobs", description: "Background jobs and safe download URLs" },
  { name: "Media", description: "Media metadata and controlled removal" },
  { name: "Platform", description: "Super admin: organizations, plans, integrations and impersonation" },
  { name: "System", description: "Health and specification" },
];
