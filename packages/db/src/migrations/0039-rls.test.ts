import { describe, expect, it } from "bun:test";

const migration = await Bun.file(
  new URL("./0039_user_api_preference.sql", import.meta.url).pathname,
).text();

describe("0039 user_api_preference migration", () => {
  it("enables row level security on the preferences table", () => {
    expect(migration).toContain('ALTER TABLE "user_api_preference" ENABLE ROW LEVEL SECURITY');
  });

  it("binds all rows to the authenticated user claim", () => {
    expect(migration).toContain('CREATE POLICY "user_api_preference_owner_policy"');
    expect(migration).toContain("FOR ALL TO app_authenticated");
    expect(migration).toContain("request.jwt.claims");
    expect(migration).toContain("USING");
    expect(migration).toContain("WITH CHECK");
  });

  it("grants dml only to the authenticated application role", () => {
    expect(migration).toContain("GRANT SELECT, INSERT, UPDATE, DELETE");
    expect(migration).toContain("TO app_authenticated");
  });
});
