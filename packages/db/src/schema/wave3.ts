import {
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { event, scheduleAssignment } from "./events";
import { organization, user } from "./auth";
import { person } from "./people";

/** One-touch confirmation/decline for a schedule assignment. */
export const scheduleAssignmentResponse = pgTable(
  "schedule_assignment_response",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    assignmentId: text("assignment_id")
      .notNull()
      .references(() => scheduleAssignment.id, { onDelete: "cascade" }),
    personId: text("person_id")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    status: text("status").notNull(),
    note: text("note"),
    respondedAt: timestamp("responded_at").defaultNow().notNull(),
  },
  (table) => [
    index("schedule_response_org_idx").on(table.organizationId),
    uniqueIndex("schedule_response_assignment_person_uidx").on(
      table.organizationId,
      table.assignmentId,
      table.personId,
    ),
  ],
);

/** Substitution request for an assigned volunteer. */
export const scheduleSubstitutionRequest = pgTable(
  "schedule_substitution_request",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    assignmentId: text("assignment_id")
      .notNull()
      .references(() => scheduleAssignment.id, { onDelete: "cascade" }),
    requestedByUserId: text("requested_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    candidatePersonId: text("candidate_person_id").references(() => person.id, {
      onDelete: "set null",
    }),
    status: text("status").default("pending").notNull(),
    responseNote: text("response_note"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    respondedAt: timestamp("responded_at"),
  },
  (table) => [index("schedule_substitution_org_idx").on(table.organizationId)],
);

/** Attendance recorded for a rehearsal event. */
export const rehearsalAttendance = pgTable(
  "rehearsal_attendance",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    eventId: text("event_id")
      .notNull()
      .references(() => event.id, { onDelete: "cascade" }),
    personId: text("person_id")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    status: text("status").default("pending").notNull(),
    markedByUserId: text("marked_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    markedAt: timestamp("marked_at").defaultNow().notNull(),
  },
  (table) => [
    index("rehearsal_attendance_org_event_idx").on(table.organizationId, table.eventId),
    uniqueIndex("rehearsal_attendance_event_person_uidx").on(
      table.organizationId,
      table.eventId,
      table.personId,
    ),
  ],
);
