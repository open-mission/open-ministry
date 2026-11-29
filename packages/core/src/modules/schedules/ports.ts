import type { assignSchema, respondSchema, substitutionSchema, answerSubstitutionSchema } from "./schemas";
import type { z } from "zod";

export interface AssignmentRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly eventId: string;
  readonly departmentId: string;
  readonly functionId: string;
  readonly personId: string;
  readonly createdAt: Date;
}

export interface AssignmentResponse {
  readonly assignmentId: string;
  readonly personId: string;
  readonly status: "confirmed" | "declined";
  readonly note: string | null;
  readonly respondedAt: Date;
}

export interface SubstitutionRequest {
  readonly id: string;
  readonly organizationId: string;
  readonly assignmentId: string;
  readonly requestedByUserId: string;
  readonly candidatePersonId: string | null;
  readonly status: "pending" | "accepted" | "declined" | "canceled";
  readonly responseNote: string | null;
}

export interface ScheduleRepositoryPort {
  listAssignments(organizationId: string, eventId: string): Promise<readonly AssignmentRecord[]>;
  findAssignment(organizationId: string, assignmentId: string): Promise<AssignmentRecord | null>;
  assign(organizationId: string, input: z.infer<typeof assignSchema>): Promise<AssignmentRecord>;
  remove(organizationId: string, assignmentId: string): Promise<void>;
  listResponses(organizationId: string, assignmentIds: readonly string[]): Promise<readonly AssignmentResponse[]>;
  saveResponse(organizationId: string, input: z.infer<typeof respondSchema>): Promise<AssignmentResponse>;
  createSubstitution(organizationId: string, input: z.infer<typeof substitutionSchema>, userId: string): Promise<SubstitutionRequest>;
  listSubstitutions(organizationId: string, assignmentIds: readonly string[]): Promise<readonly SubstitutionRequest[]>;
  findSubstitution(organizationId: string, requestId: string): Promise<SubstitutionRequest | null>;
  answerSubstitution(organizationId: string, input: z.infer<typeof answerSubstitutionSchema>): Promise<SubstitutionRequest>;
}
