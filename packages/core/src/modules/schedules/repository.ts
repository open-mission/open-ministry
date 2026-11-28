import type { z } from "zod";
import type { ClockPort } from "../../shared/clock";
import type {
  AssignmentRecord,
  AssignmentResponse,
  ScheduleRepositoryPort,
  SubstitutionRequest,
} from "./ports";
import type {
  answerSubstitutionSchema,
  assignSchema,
  respondSchema,
  substitutionSchema,
} from "./schemas";

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

export function createInMemoryScheduleRepository(clock: ClockPort): ScheduleRepositoryPort {
  const assignments: Mutable<AssignmentRecord>[] = [];
  const responses: Mutable<AssignmentResponse>[] = [];
  const substitutions: Mutable<SubstitutionRequest>[] = [];
  let sequence = 0;

  return {
    async listAssignments(organizationId, eventId) {
      return assignments
        .filter((item) => item.organizationId === organizationId && item.eventId === eventId)
        .map((item) => ({ ...item }));
    },
    async findAssignment(organizationId, assignmentId) {
      const item = assignments.find(
        (row) => row.organizationId === organizationId && row.id === assignmentId,
      );
      return item ? { ...item } : null;
    },
    async assign(organizationId, input: z.infer<typeof assignSchema>) {
      if (
        assignments.some(
          (row) =>
            row.organizationId === organizationId &&
            row.eventId === input.eventId &&
            row.functionId === input.functionId &&
            row.personId === input.personId,
        )
      ) {
        throw new Error("Essa pessoa já está escalada nesta função.");
      }
      const record: AssignmentRecord = {
        id: `assignment-${++sequence}`,
        organizationId,
        ...input,
        createdAt: clock.now(),
      };
      assignments.push(record as Mutable<AssignmentRecord>);
      return { ...record };
    },
    async remove(organizationId, assignmentId) {
      const index = assignments.findIndex(
        (row) => row.organizationId === organizationId && row.id === assignmentId,
      );
      if (index >= 0) assignments.splice(index, 1);
    },
    async listResponses(organizationId, assignmentIds) {
      return responses
        .filter(
          (row) =>
            row.assignmentId &&
            assignmentIds.includes(row.assignmentId) &&
            assignments.some(
              (item) => item.id === row.assignmentId && item.organizationId === organizationId,
            ),
        )
        .map((row) => ({ ...row }));
    },
    async saveResponse(organizationId, input: z.infer<typeof respondSchema>) {
      const assignment = assignments.find(
        (row) => row.organizationId === organizationId && row.id === input.assignmentId,
      );
      if (!assignment) throw new Error("Assignment not found.");
      const existing = responses.find((row) => row.assignmentId === input.assignmentId);
      const record: AssignmentResponse = {
        assignmentId: input.assignmentId,
        personId: assignment.personId,
        status: input.status,
        note: input.note ?? null,
        respondedAt: clock.now(),
      };
      if (existing) Object.assign(existing, record);
      else responses.push(record as Mutable<AssignmentResponse>);
      return { ...record };
    },
    async createSubstitution(
      organizationId,
      input: z.infer<typeof substitutionSchema>,
      userId: string,
    ) {
      const record: SubstitutionRequest = {
        id: `substitution-${++sequence}`,
        organizationId,
        assignmentId: input.assignmentId,
        requestedByUserId: userId,
        candidatePersonId: input.candidatePersonId ?? null,
        status: "pending",
        responseNote: null,
      };
      substitutions.push(record as Mutable<SubstitutionRequest>);
      return { ...record };
    },
    async listSubstitutions(organizationId, assignmentIds) {
      return substitutions
        .filter(
          (row) =>
            row.organizationId === organizationId && assignmentIds.includes(row.assignmentId),
        )
        .map((row) => ({ ...row }));
    },
    async findSubstitution(organizationId, requestId) {
      const request = substitutions.find(
        (row) => row.organizationId === organizationId && row.id === requestId,
      );
      return request ? { ...request } : null;
    },
    async answerSubstitution(organizationId, input: z.infer<typeof answerSubstitutionSchema>) {
      const request = substitutions.find(
        (row) => row.organizationId === organizationId && row.id === input.requestId,
      );
      if (!request) throw new Error("Substitution request not found.");
      if (request.status !== "pending") throw new Error("Substitution request already answered.");
      request.status = input.status;
      request.responseNote = input.note ?? null;
      return { ...request };
    },
  };
}
