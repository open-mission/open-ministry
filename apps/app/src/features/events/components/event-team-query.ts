import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { EventTeamsData } from "@openministry/core";
import { ApiV1Error, apiV1Request } from "@/lib/api-v1/client";

export type TeamScope = readonly [organizationId: string, userId: string, sessionId: string];

export function teamKey(scope: TeamScope, eventId: string) {
  return ["event-teams", eventId, scope] as const;
}

export function teamPath(eventId: string) {
  return `/events/${encodeURIComponent(eventId)}/teams`;
}

export function teamAccessDenied(error: unknown) {
  return error instanceof ApiV1Error && [401, 403, 404].includes(error.status);
}

export function teamOptions(scope: TeamScope, eventId: string) {
  return queryOptions({
    queryKey: teamKey(scope, eventId),
    queryFn: async ({ signal }) => {
      const { data } = await apiV1Request<EventTeamsData>(teamPath(eventId), {
        signal,
        cache: "no-store",
      });
      if (!data || data.currentUserId !== scope[1]) {
        throw new ApiV1Error({ code: "FORBIDDEN", status: 403, message: "Sessão alterada." });
      }
      return data;
    },
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: true,
  });
}

export async function refreshEventTeams(client: QueryClient, eventId: string) {
  const filter = { queryKey: ["event-teams", eventId] };
  await client.cancelQueries(filter);
  client.removeQueries({ ...filter, type: "inactive" });
  await client.invalidateQueries(filter);
}
