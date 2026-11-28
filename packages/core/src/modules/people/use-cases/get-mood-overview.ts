import { isOrganizationAdmin, requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { assertCanViewMoodOverview } from "../policy";
import { daysAgoKey } from "../date";
import type { PeopleDeps } from "./types";

export interface MoodOverview {
  readonly since: string;
  readonly average: number;
  readonly total: number;
  readonly prayerRequests: number;
  readonly talkRequests: number;
  readonly recentCareRequests: readonly {
    personId: string;
    date: string;
    score: number;
    needsPrayer: boolean;
    needsTalk: boolean;
  }[];
}

export async function getMoodOverview(
  deps: PeopleDeps,
  actor: ActorContext,
  days = 30,
): Promise<MoodOverview> {
  const organizationId = requireOrganizationId(actor);
  assertCanViewMoodOverview(actor);
  const since = daysAgoKey(deps.clock.now(), Math.min(Math.max(days, 1), 90));
  let personIds: readonly string[] | undefined;
  if (!isOrganizationAdmin(actor)) {
    personIds = await deps.people.listPersonIdsByDepartments(organizationId, actor.ledDepartmentIds);
    if (actor.personId) {
      personIds = [...new Set([...personIds, actor.personId])];
    }
  }
  const moods = await deps.people.listOrganizationMoods(organizationId, since, personIds);
  const care = moods.filter(
    (mood) => mood.needsPrayer || mood.needsTalk || mood.score <= 2,
  );
  return {
    since,
    average: moods.length
      ? Number((moods.reduce((sum, item) => sum + item.score, 0) / moods.length).toFixed(2))
      : 0,
    total: moods.length,
    prayerRequests: moods.filter((item) => item.needsPrayer).length,
    talkRequests: moods.filter((item) => item.needsTalk).length,
    recentCareRequests: care.slice(0, 15).map((item) => ({
      personId: item.personId,
      date: item.date,
      score: item.score,
      needsPrayer: item.needsPrayer,
      needsTalk: item.needsTalk,
    })),
  };
}
