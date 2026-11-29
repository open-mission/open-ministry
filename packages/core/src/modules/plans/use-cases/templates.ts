import { forbiddenError, notFoundError } from "../../../shared/errors";
import {
  isOrganizationAdmin,
  requireNotImpersonating,
  requireOrganizationId,
  type ActorContext,
} from "../../../shared/actor";
import { assertModuleEnabled } from "../../permissions/policy";
import { assertCanManagePlan } from "../policy";
import { templateSchema } from "../schemas";
import type { PlanDeps } from "./types";

async function manageTemplateEvent(deps: PlanDeps, actor: ActorContext, eventId: string) {
  const organizationId = requireOrganizationId(actor);
  const event = await deps.events.findById(organizationId, eventId);
  if (!event) throw notFoundError("Event");
  await assertCanManagePlan(deps.permissions, actor, event);
  return organizationId;
}

export async function listTemplates(deps: PlanDeps, actor: ActorContext) {
  return deps.plans.listTemplates(requireOrganizationId(actor));
}

export async function saveAsTemplate(deps: PlanDeps, actor: ActorContext, eventId: string, input: unknown) {
  const organizationId = await manageTemplateEvent(deps, actor, eventId);
  const { name } = templateSchema.parse(input);
  const items = await deps.plans.listItems(organizationId, eventId);
  return deps.plans.saveTemplate(
    organizationId,
    name,
    items.map((item) => ({
      type: item.type,
      title: item.title,
      description: item.description ?? undefined,
      durationSeconds: item.durationSeconds,
      order: item.order,
      customResponsible: item.customResponsible,
      songId: item.songId,
    })),
  );
}

export async function applyTemplate(deps: PlanDeps, actor: ActorContext, eventId: string, templateId: string) {
  const organizationId = await manageTemplateEvent(deps, actor, eventId);
  const templates = await deps.plans.listTemplates(organizationId);
  const template = templates.find((item) => item.id === templateId);
  if (!template) throw notFoundError("Plan template");
  await deps.plans.replaceAll(organizationId, eventId, template.items);
  return { eventId, templateId };
}

export async function deleteTemplate(deps: PlanDeps, actor: ActorContext, templateId: string) {
  requireNotImpersonating(actor);
  const organizationId = requireOrganizationId(actor);
  await assertModuleEnabled(deps.permissions, actor, "schedules");
  if (!isOrganizationAdmin(actor)) {
    throw forbiddenError("Only church administrators can delete plan templates.");
  }
  await deps.plans.removeTemplate(organizationId, templateId);
  return { id: templateId };
}
