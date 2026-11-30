import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { createAppDeps } from "@openministry/core";
import { createApiApp } from "@openministry/api";

type RedirectRule = {
  source: string;
  destination: string;
};

const apiPaths = [
  "/api/v1/songs",
  "/api/v1/events",
  "/api/v1/departments",
  "/api/v1/people",
  "/api/v1/offline-data",
];

describe("API routes without an active organization", () => {
  for (const path of apiPaths) {
    it(`${path} responde 401 sem redirecionar`, async () => {
      const app = createApiApp(createAppDeps(), {
        resolver: { async resolve() { return null; } },
        basePath: "/api/v1",
      });
      const response = await app.request(`http://localhost${path}`);

      expect(response.status).toBe(401);
      expect(response.headers.get("location")).toBeNull();
      const body = (await response.json()) as { error: { code: string } };
      expect(body.error.code).toBe("UNAUTHENTICATED");
    });
  }
});

describe("next.config.ts redirects", () => {
  const source = readFileSync(
    new URL("../../../next.config.ts", import.meta.url),
    "utf8",
  );
  const block = source.slice(
    source.indexOf("async redirects()"),
    source.indexOf("turbopack:"),
  );
  const rules = [
    ...block.matchAll(
      /\{\s*source: "([^"]+)",\s*destination: "([^"]+)",\s*permanent: true,?\s*\}/g,
    ),
  ].map((match) => ({
    source: match[1],
    destination: match[2],
  })) as RedirectRule[];

  it("substitui os rewrites por redirecionamentos e não usa :path*", () => {
    expect(source).not.toContain("async rewrites()");
    expect(block).not.toContain('destination: "/dashboard');
    expect(source).not.toContain(":path*");
  });

  it("mantém todas as regras como permanentes (308)", () => {
    expect(rules).toHaveLength(6);
    expect(block.match(/permanent: true/g)).toHaveLength(6);
    expect(rules.every((rule) => !rule.destination.startsWith("//"))).toBe(true);
  });

  it("declara as regras específicas antes dos curingas", () => {
    const indices = (fragment: string) => block.indexOf(fragment);

    expect(indices('source: "/dashboard"')).toBeGreaterThan(-1);
    expect(indices('source: "/dashboard/avisos"')).toBeGreaterThan(-1);
    expect(indices('source: "/avisos"')).toBeGreaterThan(-1);
    expect(indices('source: "/dashboard/events"')).toBeGreaterThan(
      indices('source: "/dashboard/avisos"'),
    );
    expect(indices('source: "/dashboard/:section')).toBeGreaterThan(
      indices('source: "/dashboard/events"'),
    );
    expect(indices('source: "/dashboard/:section([a-z0-9-]+)/:path+"')).toBeGreaterThan(
      indices('source: "/dashboard/:section([a-z0-9-]+)"'),
    );
  });

  it("restringe o primeiro segmento para evitar open redirect", () => {
    const withSection = rules.filter((rule) => rule.source.includes(":section"));

    expect(withSection).toHaveLength(2);
    for (const rule of withSection) {
      expect(rule.source).toContain(":section([a-z0-9-]+)");
      expect(rule.destination).toMatch(/^\/:section/);
    }
    expect(block).toContain('destination: "/:section"');
    expect(block).toContain('destination: "/:section/:path+"');
  });
});
