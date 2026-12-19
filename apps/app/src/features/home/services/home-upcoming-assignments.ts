import "server-only";

import { and, asc, eq, gte } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";

const MAX_HOME_ASSIGNMENTS = 3;

export async function getHomeUpcomingAssignments(
  organizationId: string,
  personId: string,
  limit = MAX_HOME_ASSIGNMENTS,
) {
  const safeLimit = Math.min(
    Math.max(Math.trunc(limit), 0),
    MAX_HOME_ASSIGNMENTS,
  );
  if (safeLimit === 0) {
    return [];
  }

  const now = new Date();
  // Keep the Home read narrow: the general history helper loads up to 500
  // assignment graphs before filtering them to the next three in JavaScript.
  const rows = await db
    .select({
      assignmentId: schema.scheduleAssignment.id,
      eventId: schema.event.id,
      eventTitle: schema.event.title,
      eventStartsAt: schema.event.startsAt,
      eventEndsAt: schema.event.endsAt,
      eventLocation: schema.event.location,
      departmentName: schema.department.name,
      functionName: schema.departmentFunction.name,
    })
    .from(schema.scheduleAssignment)
    .innerJoin(
      schema.schedule,
      eq(schema.schedule.id, schema.scheduleAssignment.scheduleId),
    )
    .innerJoin(schema.event, eq(schema.event.id, schema.schedule.eventId))
    .innerJoin(
      schema.department,
      eq(schema.department.id, schema.scheduleAssignment.departmentId),
    )
    .innerJoin(
      schema.departmentFunction,
      eq(schema.departmentFunction.id, schema.scheduleAssignment.functionId),
    )
    .where(
      and(
        eq(schema.scheduleAssignment.personId, personId),
        eq(schema.event.organizationId, organizationId),
        gte(schema.event.endsAt, now),
      ),
    )
    .orderBy(asc(schema.event.startsAt))
    .limit(safeLimit);

  return rows.map((row) => ({
    id: row.assignmentId,
    schedule: {
      event: {
        id: row.eventId,
        title: row.eventTitle,
        startsAt: row.eventStartsAt,
        endsAt: row.eventEndsAt,
        location: row.eventLocation,
      },
    },
    department: { name: row.departmentName },
    function: { name: row.functionName },
  }));
}
