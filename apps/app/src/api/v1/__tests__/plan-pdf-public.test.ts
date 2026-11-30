import { describe, expect, it, mock } from "bun:test";

const capturedItems: Array<{ description: string | null; title: string }> = [];

mock.module("@/db", () => ({
  db: {
    query: {
      event: {
        findFirst: async () => ({
          id: "event-1",
          organizationId: "org-1",
          title: "Culto de Domingo",
          kind: "service",
          location: "Templo",
          startsAt: new Date("2026-12-13T09:00:00.000Z"),
          endsAt: new Date("2026-12-13T11:00:00.000Z"),
          publicShareToken: "valid-public-token-123456",
          isPublicShareEnabled: true,
          publicShareAllowPdf: true,
          publicShareUpdatedAt: new Date("2026-12-10T10:00:00.000Z"),
          organization: { name: "Igreja Central", logo: null },
          planItems: [
            {
              id: "item-1",
              type: "header",
              title: "Abertura",
              description: "NOTA INTERNA SECRETA DE PALCO",
              durationSeconds: 0,
              order: 0,
              person: null,
              song: null,
              customResponsible: null,
            },
            {
              id: "item-2",
              type: "item",
              title: "Louvor",
              description: "MICROFONE RESERVA",
              durationSeconds: 600,
              order: 1,
              person: { name: "João" },
              song: { title: "Grandes Coisas", tone: "G" },
              customResponsible: null,
            },
          ],
        }),
      },
    },
  },
}));

mock.module("@/lib/pdf/generator", () => ({
  generateEventPlanPdfStream: async (data: {
    items: Array<{ description: string | null; title: string }>;
  }) => {
    capturedItems.push(...data.items);
    return new ReadableStream();
  },
}));

const { createPlanPdfAdapter } = await import("../adapters/drizzle/plan-pdf");

describe("createPlanPdfAdapter().renderForShareToken", () => {
  it("sanitizes internal stage notes (description) before rendering public PDF", async () => {
    capturedItems.length = 0;
    const adapter = createPlanPdfAdapter();
    const doc = await adapter.renderForShareToken(
      "valid-public-token-123456",
      new Date("2026-12-11T10:00:00.000Z"),
    );

    expect(doc).not.toBeNull();
    expect(capturedItems).toHaveLength(2);
    expect(capturedItems.every((item) => item.description === null)).toBe(true);
  });

  it("fails closed when share timestamp is expired", async () => {
    const adapter = createPlanPdfAdapter();
    const doc = await adapter.renderForShareToken(
      "valid-public-token-123456",
      new Date("2028-12-11T10:00:00.000Z"),
    );

    expect(doc).toBeNull();
  });
});
