import type { PlatformActor } from "../policy";
import { assertPlatformAccess } from "../policy";
import { parsePagination, paginate } from "../../../shared/pagination";
import type { ListAuditLogsInput } from "../schemas";
import type { PlatformDeps } from "./types";

export async function listPlatformAuditLogs(
  deps: PlatformDeps,
  actor: PlatformActor,
  input: ListAuditLogsInput,
) {
  assertPlatformAccess(actor, "read-audit");
  const page = parsePagination({ limit: input.limit });
  const entries = await deps.platform.listAuditLogs({ ...input, limit: page.limit });
  return paginate(entries, page);
}
