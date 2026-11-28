import { ApiReference } from "@scalar/nextjs-api-reference";

export const GET = ApiReference({
  pageTitle: "OpenMinistry API",
  theme: "default",
  sources: [
    {
      url: "/api/v1/openapi.json",
      title: "OpenMinistry API v1 (gerada automaticamente)",
    },
    {
      url: "/api/openapi",
      title: "OpenMinistry API (legada)",
    },
    {
      url: "/api/auth/open-api/generate-schema",
      title: "Autenticação (Better Auth)",
    },
  ],
});
