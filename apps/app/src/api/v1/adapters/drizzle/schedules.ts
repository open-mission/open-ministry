import "server-only";

import { and, eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  validationError,
  type AssignmentRecord,
  type AssignmentResponse,
  type ScheduleRepositoryPort,
  type SubstitutionRequest,
} from "@openministry/core";

import { cacheInvalidateTags } from "@/lib/cache";
import { queueScheduleMessagesForDepartment } from "@/lib/schedule-messages";

async function assertOrganizationRefs(
  organizationId: string,
  departmentId: string,
  functionId: string,
  personIds: readonly string[],
): Promise<void> {
  const department = await db
    .select({ id: schema.department.id })
    .from(schema.department)
    .where(
      and(eq(schema.department.organizationId, organizationId), eq(schema.department.id, departmentId)),
    )
    .limit(1);
  if (!department[0]) throw validationError("Department does not belong to the active organization.");
  const fn = await db
    .select({ id: schema.departmentFunction.id })
    .from(schema.departmentFunction)
    .where(
      and(
        eq(schema.departmentFunction.id, functionId),
        eq(schema.departmentFunction.departmentId, departmentId),
      ),
    )
    .limit(1);
  if (!fn[0]) throw validationError("Function does not belong to this department.");
  const ids = [...new Set(personIds)];
  if (ids.length) {
    const people = await db
      .select({ id: schema.person.id })
      .from(schema.person)
      .where(
        and(eq(schema.person.organizationId, organizationId), inArray(schema.person.id, ids)),
      );
    if (people.length !== ids.length) {
      throw validationError("Person does not belong to the active organization.");
    }
  }
}

async function scopedAssignment(organizationId: string, assignmentId: string, assignmentTable = schema.scheduleAssignment) {
  const rows = await db
    .select({ id: assignmentTable.id, eventId: schema.schedule.eventId })
    .from(assignmentTable)
    .innerJoin(schema.schedule, eq(schema.schedule.id, assignmentTable.scheduleId))
    .innerJoin(schema.event, eq(schema.event.id, schema.schedule.eventId))
    .where(and(eq(schema.event.organizationId, organizationId), eq(assignmentTable.id, assignmentId)))
    .limit(1);
  return rows[0] ?? null;
}

export function createDrizzleScheduleRepository(): ScheduleRepositoryPort {
  return {
    async listAssignments(organizationId, eventId) {
      const event = await db
        .select({ id: schema.event.id })
        .from(schema.event)
        .where(and(eq(schema.event.organizationId, organizationId), eq(schema.event.id, eventId)))
        .limit(1);
      if (!event[0]) return [];
      const schedule = await db
        .select({ id: schema.schedule.id })
        .from(schema.schedule)
        .where(eq(schema.schedule.eventId, eventId))
        .limit(1);
      if (!schedule[0]) return [];
      const rows = await db
        .select()
        .from(schema.scheduleAssignment)
        .where(eq(schema.scheduleAssignment.scheduleId, schedule[0].id));
      return rows.map(
        (row): AssignmentRecord => ({
          id: row.id,
          organizationId,
          eventId,
          departmentId: row.departmentId,
          functionId: row.functionId,
          personId: row.personId,
          createdAt: row.createdAt,
        }),
      );
    },
    async findAssignment(organizationId, assignmentId) {
      if (!(await scopedAssignment(organizationId, assignmentId))) return null;
      const rows = await db
        .select()
        .from(schema.scheduleAssignment)
        .where(eq(schema.scheduleAssignment.id, assignmentId))
        .limit(1);
      const row = rows[0];
      if (!row) return null;
      const schedule = await db
        .select({ eventId: schema.schedule.eventId })
        .from(schema.schedule)
        .where(eq(schema.schedule.id, row.scheduleId))
        .limit(1);
      return {
        id: row.id,
        organizationId,
        eventId: schedule[0]?.eventId ?? "",
        departmentId: row.departmentId,
        functionId: row.functionId,
        personId: row.personId,
        createdAt: row.createdAt,
      };
    },
    async assign(organizationId, input) {
      const event = await db
        .select({ id: schema.event.id })
        .from(schema.event)
        .where(
          and(eq(schema.event.organizationId, organizationId), eq(schema.event.id, input.eventId)),
        )
        .limit(1);
      if (!event[0]) throw new Error("Event not found in organization.");

      // Eventos recorrentes nascem sem linha em `schedule`; a atribuição deve
      // abrir a escala sob demanda, como a server action faz. Sem isso, o
      // endpoint v1 falhava com "Event not found" mesmo com o evento existindo.
      await db
        .insert(schema.schedule)
        .values({ id: crypto.randomUUID(), eventId: input.eventId })
        .onConflictDoNothing();
      const schedule = await db
        .select({ id: schema.schedule.id })
        .from(schema.schedule)
        .where(eq(schema.schedule.eventId, input.eventId))
        .limit(1);
      if (!schedule[0]) throw new Error("Event not found in organization.");

      await assertOrganizationRefs(organizationId, input.departmentId, input.functionId, [input.personId]);
      const id = crypto.randomUUID();
      await db.insert(schema.scheduleAssignment).values({
        id,
        scheduleId: schedule[0].id,
        departmentId: input.departmentId,
        functionId: input.functionId,
        personId: input.personId,
      });
      const details = await db
        .select({
          organizationName: schema.organization.name,
          eventTitle: schema.event.title,
          startsAt: schema.event.startsAt,
          departmentName: schema.department.name,
        })
        .from(schema.event)
        .innerJoin(schema.organization, eq(schema.organization.id, schema.event.organizationId))
        .innerJoin(schema.department, eq(schema.department.id, input.departmentId))
        .where(
          and(
            eq(schema.event.id, input.eventId),
            eq(schema.event.organizationId, organizationId),
          ),
        )
        .limit(1);
      if (details[0]) {
        try {
          const notificationResult = await queueScheduleMessagesForDepartment({
            organizationId,
            churchName: details[0].organizationName,
            event: { id: input.eventId, title: details[0].eventTitle, startsAt: details[0].startsAt },
            departmentId: input.departmentId,
            departmentName: details[0].departmentName,
            actorId: null,
            personIds: [input.personId],
          });
          if (!notificationResult.ok) {
            console.error("Schedule assignment WhatsApp queue failed:", notificationResult.error);
          }
        } catch (error) {
          console.error("Schedule assignment was saved but WhatsApp queueing failed:", error);
        }
      }
      await cacheInvalidateTags(
        `events:${organizationId}`,
        `event:${input.eventId}`,
      );
      return { id, organizationId, ...input, createdAt: new Date() };
    },
    async remove(organizationId, assignmentId) {
      const scoped = await scopedAssignment(organizationId, assignmentId);
      if (!scoped) return;
      await db
        .delete(schema.scheduleAssignment)
        .where(eq(schema.scheduleAssignment.id, assignmentId));
      await cacheInvalidateTags(
        `events:${organizationId}`,
        `event:${scoped.eventId}`,
      );
    },
    async listResponses(organizationId, assignmentIds) {
      if (!assignmentIds.length) return [];
      const rows = await db
        .select()
        .from(schema.scheduleAssignmentResponse)
        .where(
          and(
            eq(schema.scheduleAssignmentResponse.organizationId, organizationId),
            inArray(schema.scheduleAssignmentResponse.assignmentId, [...assignmentIds]),
          ),
        );
      return rows.map(
        (row): AssignmentResponse => ({
          assignmentId: row.assignmentId,
          personId: row.personId,
          status: row.status as AssignmentResponse["status"],
          note: row.note,
          respondedAt: row.respondedAt,
        }),
      );
    },
    async saveResponse(organizationId, input) {
      if (!(await scopedAssignment(organizationId, input.assignmentId))) {
        throw new Error("Assignment not found in organization.");
      }
      const assignment = await this.findAssignment(organizationId, input.assignmentId);
      await db
        .insert(schema.scheduleAssignmentResponse)
        .values({
          id: crypto.randomUUID(),
          organizationId,
          assignmentId: input.assignmentId,
          personId: assignment?.personId ?? "",
          status: input.status,
          note: input.note ?? null,
        })
        .onConflictDoUpdate({
          target: [
            schema.scheduleAssignmentResponse.organizationId,
            schema.scheduleAssignmentResponse.assignmentId,
            schema.scheduleAssignmentResponse.personId,
          ],
          set: { status: input.status, note: input.note ?? null, respondedAt: new Date() },
        });
      return {
        assignmentId: input.assignmentId,
        personId: assignment?.personId ?? "",
        status: input.status,
        note: input.note ?? null,
        respondedAt: new Date(),
      };
    },
    async createSubstitution(organizationId, input, userId) {
      const assignment = await this.findAssignment(organizationId, input.assignmentId);
      if (!assignment) throw new Error("Assignment not found in organization.");
      if (input.candidatePersonId) {
        await assertOrganizationRefs(
          organizationId,
          assignment.departmentId,
          assignment.functionId,
          [input.candidatePersonId],
        );
      }
      const id = crypto.randomUUID();
      await db.insert(schema.scheduleSubstitutionRequest).values({
        id,
        organizationId,
        assignmentId: input.assignmentId,
        requestedByUserId: userId,
        candidatePersonId: input.candidatePersonId ?? null,
      });
      return {
        id,
        organizationId,
        assignmentId: input.assignmentId,
        requestedByUserId: userId,
        candidatePersonId: input.candidatePersonId ?? null,
        status: "pending",
        responseNote: null,
      };
    },
    async listSubstitutions(organizationId, assignmentIds) {
      if (!assignmentIds.length) return [];
      const rows = await db
        .select()
        .from(schema.scheduleSubstitutionRequest)
        .where(
          and(
            eq(schema.scheduleSubstitutionRequest.organizationId, organizationId),
            inArray(schema.scheduleSubstitutionRequest.assignmentId, [...assignmentIds]),
          ),
        );
      return rows.map((row) => toSubstitution(row));
    },
    async findSubstitution(organizationId, requestId) {
      const rows = await db
        .select()
        .from(schema.scheduleSubstitutionRequest)
        .where(
          and(
            eq(schema.scheduleSubstitutionRequest.organizationId, organizationId),
            eq(schema.scheduleSubstitutionRequest.id, requestId),
          ),
        )
        .limit(1);
      return rows[0] ? toSubstitution(rows[0]) : null;
    },
    async answerSubstitution(organizationId, input) {
      const updatedRows = await db
        .update(schema.scheduleSubstitutionRequest)
        .set({ status: input.status, responseNote: input.note ?? null, respondedAt: new Date() })
        .where(
          and(
            eq(schema.scheduleSubstitutionRequest.organizationId, organizationId),
            eq(schema.scheduleSubstitutionRequest.id, input.requestId),
            eq(schema.scheduleSubstitutionRequest.status, "pending"),
          ),
        )
        .returning({ id: schema.scheduleSubstitutionRequest.id });
      if (!updatedRows[0]) throw new Error("Substitution request already answered or not found.");
      const updated = await this.findSubstitution(organizationId, input.requestId);
      if (!updated) throw new Error("Substitution request not found.");
      return updated;
    },
  };
}

function toSubstitution(row: typeof schema.scheduleSubstitutionRequest.$inferSelect): SubstitutionRequest {
  return {
    id: row.id,
    organizationId: row.organizationId,
    assignmentId: row.assignmentId,
    requestedByUserId: row.requestedByUserId,
    candidatePersonId: row.candidatePersonId,
    status: row.status as SubstitutionRequest["status"],
    responseNote: row.responseNote,
  };
}
