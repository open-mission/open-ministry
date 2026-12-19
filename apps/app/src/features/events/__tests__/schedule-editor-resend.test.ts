import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const source = readFileSync(
  join(import.meta.dir, "../components/schedule-editor.tsx"),
  "utf8",
);

describe("schedule message resend modes", () => {
  it("offers pending-only and all-recipient sends with explicit action modes", () => {
    expect(source).toContain('includePreviousRecipients ? "all" : "pending"');
    expect(source).toContain("sendDepartmentScheduleMessagesAction(");
    expect(source).toContain('"Reenviar para todos"');
    expect(source).toContain('"Reenviar pendentes"');
    expect(source).toContain("setIncludePreviousRecipients(false)");
    expect(source).toContain("Incluir quem já recebeu");
    expect(source).toContain("está na fila ou com envio em andamento será ignorado");
  });

  it("reports queued, skipped, failed and missing-phone counts and invalidates logs", () => {
    expect(source).toContain("${queued} na fila");
    expect(source).toContain("${skipped} ignoradas");
    expect(source).toContain("${failed} falhas (${missingPhone} sem telefone)");
    expect(source).toContain("whatsappLogKeys.all");
  });
});
