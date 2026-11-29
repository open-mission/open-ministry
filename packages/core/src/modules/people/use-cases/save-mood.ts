import { notFoundError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { assertCanSaveMood } from "../policy";
import { dateKeyInSaoPaulo } from "../date";
import { moodSchema, type MoodInput } from "../schemas";
import type { PeopleDeps } from "./types";

export async function saveMood(deps: PeopleDeps, actor: ActorContext, input: MoodInput) {
  const organizationId = requireOrganizationId(actor);
  const person = actor.personId
    ? await deps.people.findById(organizationId, actor.personId)
    : null;
  if (!person) throw notFoundError("Person");
  assertCanSaveMood(actor, person);
  const mood = moodSchema.parse(input);
  const date = dateKeyInSaoPaulo(deps.clock.now());
  const saved = await deps.people.upsertMood(organizationId, person.id, actor.userId, date, mood);
  await deps.audit.record({
    action: "people.mood_saved",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "person",
    targetId: person.id,
    summary: "Daily mood recorded.",
    organizationId,
    metadata: { score: mood.score, needsPrayer: mood.needsPrayer },
  });
  return saved;
}
