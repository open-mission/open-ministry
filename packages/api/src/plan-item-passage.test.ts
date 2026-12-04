import { describe, expect, it } from "bun:test";
import {
  createActorContext,
  createAppDeps,
  FixedClock,
  type AppDeps,
} from "@openministry/core";
import { createApiApp } from "./app";
import type { ResolvedIdentity } from "./types";

const now = new Date("2026-12-10T10:00:00.000Z");

const admin = createActorContext({
  userId: "admin-1",
  email: "admin@church.test",
  organizationId: "org-1",
  role: "admin",
  requestId: "r1",
  authType: "session",
});

function setup() {
  let identity: ResolvedIdentity | null = null;
  const deps: AppDeps = createAppDeps({ clock: new FixedClock(now) });
  const app = createApiApp(deps, {
    resolver: {
      async resolve() {
        return identity;
      },
    },
  });
  identity = { actor: admin, platformRole: "user", platformStatements: [] };
  return { app, deps };
}

describe("Plan item passage contract", () => {
  it("creates and reads back the Sunday passage", async () => {
    const { app, deps } = setup();
    await deps.permissions.setModuleEnabled("org-1", "schedules", true);
    const event = await deps.events.create("org-1", {
      title: "Culto",
      kind: "service",
      startsAt: new Date("2026-12-13T09:00:00.000Z"),
      endsAt: new Date("2026-12-13T11:00:00.000Z"),
      recurrence: "none",
      recurrenceInterval: 1,
      departmentIds: [],
    });

    const created = await app.request(`/plans/${event.id}/items`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        type: "item",
        title: "Leitura bíblica",
        passage: "João 15:1-8",
        passageNote: "Ler antes da mensagem",
        durationSeconds: 180,
      }),
    });

    expect(created.status).toBe(201);
    const createdBody = (await created.json()) as {
      data: { id: string; passage: string | null; passageNote: string | null };
    };
    expect(createdBody.data.passage).toBe("João 15:1-8");
    expect(createdBody.data.passageNote).toBe("Ler antes da mensagem");

    const plan = await app.request(`/plans/${event.id}`);
    expect(plan.status).toBe(200);
    const planBody = (await plan.json()) as {
      data: {
        items: Array<{
          id: string;
          passage: string | null;
          passageNote: string | null;
        }>;
      };
    };
    const item = planBody.data.items.find((row) => row.id === createdBody.data.id);
    expect(item?.passage).toBe("João 15:1-8");
    expect(item?.passageNote).toBe("Ler antes da mensagem");

    const updated = await app.request(`/plans/items/${createdBody.data.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ passage: "Salmo 23", passageNote: null }),
    });
    expect(updated.status).toBe(200);
    const updatedBody = (await updated.json()) as {
      data: { passage: string | null; passageNote: string | null };
    };
    expect(updatedBody.data.passage).toBe("Salmo 23");
    expect(updatedBody.data.passageNote).toBeNull();
  });
});
