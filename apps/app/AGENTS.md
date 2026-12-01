<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Escopo `apps/app`

Siga todas as regras da raiz: `../../AGENTS.md` e `../../DESIGN.md`.

Para qualquer tela em `src/app/(app)/`:

- Use `PageHeaderScaffold` (ou `EditorialHeader`) e apenas os tokens semânticos
  `santuario-*`; zero cor literal.
- Copie estrutura do molde oficial listado no `AGENTS.md`, nunca de arquivo
  marcado `@deprecated` nem de tela legada.
- Tela já migrada consome a API v1 (`/api/v1/*`), não `@/app/actions`.
