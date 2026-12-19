import { describe, expect, it } from "bun:test";

import { projectScheduleSummaries } from "@/components/schedules/schedule-summary";

type FullEvent = Parameters<typeof projectScheduleSummaries>[0][number];

const startsAt = new Date("2026-12-06T12:00:00.000Z");
const endsAt = new Date("2026-12-06T14:00:00.000Z");

function fullEvent() {
  return {
    id: "event-1",
    organizationId: "org-1",
    kind: "service",
    title: "Culto de Celebração",
    description: "Descrição interna que não deve ir para a tela",
    location: "Templo principal",
    startsAt,
    endsAt,
    createdAt: new Date("2026-11-01T10:00:00.000Z"),
    updatedAt: new Date("2026-11-02T10:00:00.000Z"),
    departments: [
      {
        eventId: "event-1",
        departmentId: "dept-louvor",
        department: {
          id: "dept-louvor",
          organizationId: "org-1",
          name: "Louvor",
          color: "#123456",
          functions: [
            {
              id: "fn-vocal",
              departmentId: "dept-louvor",
              name: "Vocal",
              description: "Função interna",
            },
            {
              id: "fn-bateria",
              departmentId: "dept-louvor",
              name: "Bateria",
              description: "Função interna",
            },
          ],
        },
      },
    ],
    functions: [
      {
        id: "ef-1",
        eventId: "event-1",
        departmentId: "dept-louvor",
        functionId: "fn-vocal",
        notes: "Notas internas",
      },
      {
        id: "ef-2",
        eventId: "event-1",
        departmentId: "dept-louvor",
        functionId: "fn-bateria",
      },
    ],
    schedule: {
      id: "schedule-1",
      eventId: "event-1",
      assignments: [
        {
          id: "as-1",
          scheduleId: "schedule-1",
          personId: "person-1",
          departmentId: "dept-louvor",
          functionId: "fn-vocal",
          status: "pending",
          person: {
            id: "person-1",
            organizationId: "org-1",
            name: "Maria",
            email: "maria@example.com",
            image: null,
            birthday: "1990-01-01",
            userId: "user-1",
            user: {
              id: "user-1",
              name: "Maria Souza",
              email: "maria@example.com",
              image: "https://example.com/maria.png",
              role: "member",
            },
          },
          function: {
            id: "fn-vocal",
            departmentId: "dept-louvor",
            name: "Vocal",
            description: "Função interna",
          },
        },
      ],
    },
  } as unknown as FullEvent;
}

describe("projectScheduleSummary", () => {
  it("keeps only the fields used by the schedules client view", () => {
    const [summary] = projectScheduleSummaries([fullEvent()]);

    expect(summary).toEqual({
      id: "event-1",
      title: "Culto de Celebração",
      location: "Templo principal",
      startsAt,
      endsAt,
      departments: [
        {
          departmentId: "dept-louvor",
          department: {
            name: "Louvor",
            functions: [
              { id: "fn-vocal", name: "Vocal" },
              { id: "fn-bateria", name: "Bateria" },
            ],
          },
        },
      ],
      functions: [
        { departmentId: "dept-louvor", functionId: "fn-vocal" },
        { departmentId: "dept-louvor", functionId: "fn-bateria" },
      ],
      schedule: {
        assignments: [
          {
            id: "as-1",
            personId: "person-1",
            departmentId: "dept-louvor",
            functionId: "fn-vocal",
            person: {
              name: "Maria",
              image: null,
              user: {
                name: "Maria Souza",
                image: "https://example.com/maria.png",
              },
            },
          },
        ],
      },
    });

    expect(JSON.stringify(summary)).not.toContain("maria@example.com");
    expect(JSON.stringify(summary)).not.toContain("Descrição interna");
    expect(JSON.stringify(summary)).not.toContain("Notas internas");
  });

  it("preserves events without a schedule", () => {
    const eventWithoutSchedule = {
      ...fullEvent(),
      schedule: null,
    } as unknown as FullEvent;

    const [summary] = projectScheduleSummaries([eventWithoutSchedule]);

    expect(summary?.schedule).toBeNull();
  });
});
