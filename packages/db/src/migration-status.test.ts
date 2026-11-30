import { describe, expect, it } from "bun:test";

import { summarizeMigrationStatus } from "./migration-status";

const local = [
  { tag: "0001_a.sql", hash: "a" },
  { tag: "0002_b.sql", hash: "b" },
  { tag: "0003_c.sql", hash: "c" },
];

describe("summarizeMigrationStatus", () => {
  it("identifica pendências pelo hash", () => {
    const result = summarizeMigrationStatus(local, [
      { hash: "a", createdAt: "1" },
      { hash: "b", createdAt: "2" },
    ]);
    expect(result.totalLocal).toBe(3);
    expect(result.appliedKnown).toBe(2);
    expect(result.pending.map((file) => file.tag)).toEqual(["0003_c.sql"]);
    expect(result.unknownApplied).toEqual([]);
  });

  it("não acusa pendência quando tudo está aplicado", () => {
    const result = summarizeMigrationStatus(
      local,
      local.map((file, index) => ({ hash: file.hash, createdAt: String(index) })),
    );
    expect(result.pending).toEqual([]);
    expect(result.appliedKnown).toBe(3);
  });

  it("aponta histórico divergente (hash no banco sem arquivo)", () => {
    const result = summarizeMigrationStatus(local, [
      { hash: "a", createdAt: "1" },
      { hash: "b", createdAt: "2" },
      { hash: "c", createdAt: "3" },
      { hash: "manual", createdAt: "4" },
    ]);
    expect(result.pending).toEqual([]);
    expect(result.unknownApplied.map((row) => row.hash)).toEqual(["manual"]);
  });

  it("banco vazio marca todas as migrations como pendentes", () => {
    const result = summarizeMigrationStatus(local, []);
    expect(result.appliedKnown).toBe(0);
    expect(result.pending).toHaveLength(3);
  });
});