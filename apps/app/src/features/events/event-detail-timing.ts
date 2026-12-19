import { appLogger } from "@/lib/telemetry/logger";

type EventDetailTimingOperation =
  | "auth.organizationContext"
  | "event.header"
  | "permission.access"
  | "permission.rehearsalActions"
  | "permission.headerActions"
  | "permission.plan"
  | "event.teams"
  | "event.plan"
  | "event.assignments"
  | "event.departments"
  | "event.availability";

function isEventDetailTimingEnabled(): boolean {
  if (process.env.VERCEL_ENV === "preview") return true;

  return (
    process.env.NODE_ENV !== "production" &&
    process.env.VERCEL_ENV !== "production" &&
    process.env.EVENT_DETAIL_TIMING === "1"
  );
}

export async function measureEventDetail<T>(
  operation: EventDetailTimingOperation,
  callback: () => Promise<T>,
): Promise<T> {
  if (!isEventDetailTimingEnabled()) return callback();

  const startedAt = performance.now();
  let outcome: "success" | "error" = "success";

  try {
    return await callback();
  } catch (error) {
    outcome = "error";
    throw error;
  } finally {
    try {
      appLogger.debug("Event detail server timing", {
        operation,
        durationMs: Math.round((performance.now() - startedAt) * 100) / 100,
        outcome,
      });
    } catch {
      // Timing must never change the page result or replace its original error.
    }
  }
}
