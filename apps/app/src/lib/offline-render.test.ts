import { expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { OFFLINE_STORAGE_KEY, OFFLINE_IDENTITY_KEY } from "./offline-cache";

it("renders cached fields as text and allows only numeric phone links", () => {
  const html = readFileSync(join(import.meta.dir, "../../public/offline.html"), "utf8");
  const script = html.split("<script>")[1].split("</script>")[0];
  const name = "<b>Example & Co</b>";
  const payload = {
    myAssignments: [{ eventTitle: name }],
    fullSchedules: [{ roster: [{ personName: name, personPhone: "invalid" }] }],
    ordersOfService: [{ items: [{ description: name, responsibleName: name }] }],
    emergencyContacts: [{ name, phone: "+55 (11) 1234-5678" }, { name, phone: "bad" }],
  };
  const values = new Map([
    [OFFLINE_IDENTITY_KEY, "test"],
    [OFFLINE_STORAGE_KEY, JSON.stringify({ identityKey: "test", expiresAt: Date.now() + 60000, payload })],
  ]);
  const rendered: string[] = [];
  runInNewContext(script, {
    localStorage: { getItem: (key: string) => values.get(key) },
    document: { getElementById: () => ({
      classList: { remove() {} },
      set innerHTML(value: string) { rendered.push(value); },
    }) },
  });
  expect(rendered).toHaveLength(4);
  for (const panel of rendered) {
    expect(panel).toContain("&lt;b&gt;Example &amp; Co&lt;/b&gt;");
    expect(panel).not.toContain(name);
  }
  expect(rendered.join("").match(/href="tel:[^"]+"/g)).toEqual(['href="tel:+551112345678"']);
});
