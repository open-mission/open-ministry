import { describe, expect, it, mock } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { DepartmentRecord } from "@/lib/departments";

mock.module("next/navigation", () => ({
  useRouter: () => ({
    refresh: () => undefined,
    push: () => undefined,
    replace: () => undefined,
    prefetch: () => undefined,
  }),
  usePathname: () => "/events/event-1",
  useSearchParams: () => new URLSearchParams(),
  redirect: () => undefined,
  notFound: () => undefined,
}));

const { ScheduleEditor } = await import(
  "@/features/events/components/schedule-editor"
);

const SRC = join(import.meta.dir, "../../..");

const department = {
  id: "dept-1",
  name: "Louvor",
  functions: [{ id: "fn-1", name: "Vocal" }],
  members: [
    {
      personId: "person-1",
      isLeader: true,
      person: { id: "person-1", name: "Ana Lima", email: null, image: null },
    },
  ],
} as unknown as DepartmentRecord;

const assignment = {
  id: "assignment-1",
  departmentId: "dept-1",
  functionId: "fn-1",
  personId: "person-1",
  person: { id: "person-1", name: "Ana Lima", email: null, image: null },
  function: { name: "Vocal" },
};

function renderEditor(props: { canManageAssignments?: boolean; assignments?: typeof assignment[] } = {}) {
  return renderToStaticMarkup(
    createElement(ScheduleEditor, {
      eventId: "event-1",
      departments: [department],
      assignments: props.assignments ?? [assignment],
      canManageAssignments: props.canManageAssignments ?? true,
      currentUserId: "user-1",
      isAdmin: true,
      onAddAssignment: () => undefined,
      onRemoveAssignment: () => undefined,
      onRestoreAssignment: () => undefined,
    } as never),
  );
}

describe("Salvar escala — aviso por departamento", () => {
  it("mostra o botão para quem gerencia e há gente escalada", () => {
    const markup = renderEditor();

    expect(markup).toContain("Salvar escala");
    expect(markup).toContain("1 pessoa escalada");
  });

  it("não mostra o botão quando o departamento está vazio", () => {
    const markup = renderEditor({ assignments: [] });

    expect(markup).not.toContain("Salvar escala");
  });

  it("enfileira com intervalo entre as mensagens", () => {
    const action = readFileSync(
      join(SRC, "app/actions/events/schedules.ts"),
      "utf8",
    );
    const block = action.slice(
      action.indexOf("export async function notifyDepartmentAssignmentsAction"),
      action.indexOf("export async function copyLastScaleAction"),
    );

    expect(action).toContain("WHATSAPP_MESSAGE_GAP_SECONDS = 25");
    expect(block).toContain("delaySeconds: index * WHATSAPP_MESSAGE_GAP_SECONDS");
    expect(block).toContain("channels: [\"whatsapp\"]");
    expect(block).toContain("recipientPhone");
    // A ação não grava escala: só avisa quem já está escalado.
    expect(block).not.toContain("scheduleAssignment).values");
  });

  it("a fila respeita o atraso por job", () => {
    const queue = readFileSync(join(SRC, "lib/queue.ts"), "utf8");

    expect(queue).toContain("delaySeconds?: number");
    expect(queue).toContain("delay: options.delaySeconds");
  });
});
