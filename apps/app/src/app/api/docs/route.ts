import { ApiReference } from "@scalar/nextjs-api-reference";

/**
 * Scalar is served from the local @scalar/api-reference ESM bundle at
 * /api/docs/scalar.js, so the global CSP ('self') stays unchanged.
 */
export const GET = ApiReference(
  {
    pageTitle: "OpenMinistry API v1",
    theme: "default",
    // Single-file UMD bundle: no ESM chunk requests and no CDN fallback.
    cdn: "/api/docs/scalar.js",
    bundle: false,
    withDefaultFonts: false,
    persistAuth: true,
    proxyUrl: undefined,
    sources: [
      {
        url: "/api/v1/openapi.json",
        title: "OpenMinistry API v1",
      },
      {
        url: "/api/auth/open-api/generate-schema",
        title: "Autenticação (Better Auth)",
      },
    ],
    customCss: `.scalar-app { --scalar-font: ui-sans-serif, system-ui, sans-serif; }`,
  },
  {
    headers: {
      "Cache-Control": "no-store",
    },
  },
);
