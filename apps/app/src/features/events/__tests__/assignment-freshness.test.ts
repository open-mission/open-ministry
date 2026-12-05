import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SRC = join(import.meta.dir, "../../..");

function read(path: string) {
  return readFileSync(join(SRC, path), "utf8");
}

/** Trecho da função `getEvent` em `lib/events.ts`, até o próximo export. */
function getEventSource() {
  const source = read("lib/events.ts");
  const start = source.indexOf("export async function getEvent(");
  const end = source.indexOf("export type EventRecord", start);
  return source.slice(start, end);
}

describe("escalação dentro do evento — atualização imediata", () => {
  it("não cacheia a leitura do evento", () => {
    const source = getEventSource();

    // Um cache aqui (era 120s) fazia o router.refresh() reidratar a tela com a
    // escalação antiga, inclusive em outra instância com L1 aquecido.
    expect(source.length).toBeGreaterThan(0);
    expect(source).not.toContain("remember(");
  });

  it("remove pela mesma server action que adiciona, não pela API v1", () => {
    const source = read(
      "features/events/components/remove-assignment-button.tsx",
    );

    // A API v1 apaga no banco mas não invalida o cache da tela.
    expect(source).toContain("removeScheduleAssignmentAction");
    expect(source).not.toContain("removeScheduleAssignmentV1");
    expect(source).toContain("router.refresh()");
  });

  it("a action de escalar e remover invalida a tela do evento", () => {
    const actions = read("app/actions/events/schedules.ts");

    expect(actions).toContain("await revalidateEvents(parsed.data.eventId");
    expect(actions).toContain("await revalidateEvents(");
    expect(actions).toContain("removeScheduleAssignmentAction");
  });

  it("a invalidação limpa caminhos e tags do evento", () => {
    const helpers = read("lib/events/action-helpers.ts");
    const block = helpers.slice(
      helpers.indexOf("async function revalidateEvents("),
      helpers.indexOf("function functionsFromForm("),
    );

    expect(block).toContain('revalidatePath("/")');
    expect(block).toContain('revalidatePath("/events")');
    expect(block).toContain("cacheInvalidateTags");
    expect(block).toContain('tags.push(`event:${eventId}`)');
  });
});
