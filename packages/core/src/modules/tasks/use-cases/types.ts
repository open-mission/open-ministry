import type { PermissionRepositoryPort } from "../../permissions/ports";
import type { TaskRepositoryPort } from "../ports";

export interface TaskDeps {
  readonly tasks: TaskRepositoryPort;
  readonly permissions: PermissionRepositoryPort;
}
