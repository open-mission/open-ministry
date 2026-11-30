import type { PermissionRepositoryPort } from "../../permissions/ports";
import type {
  CommunicationRepositoryPort,
  MailerPort,
  PushPort,
  WhatsappLogsPort,
  WhatsappPort,
  WorkflowPort,
} from "../ports";

export interface CommunicationDeps {
  readonly communication: CommunicationRepositoryPort;
  readonly whatsappLogs: WhatsappLogsPort;
  readonly permissions: PermissionRepositoryPort;
  readonly mailer: MailerPort;
  readonly whatsapp: WhatsappPort;
  readonly push: PushPort;
  /** Optional host automation hook; channel delivery never depends on it. */
  readonly workflow?: WorkflowPort;
}
