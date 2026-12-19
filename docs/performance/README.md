# Medição Local de Performance (`@openministry/app`)

Runbook enxuto e reproduzível para medir chunks do build de produção do Next.js 16 e, opcionalmente, tempos de rotas via Playwright já instalado no repositório.

> **Segurança por padrão:** nenhum script lê/grava segredos em relatório, envia tráfego para produção ou faz instalações. Por padrão, o script de rotas aceita apenas endereços de loopback (`127.0.0.1`, `localhost`, `[::1]`).

## 1. Medir chunks do build de produção

Gere o build de produção:

```bash
bun --filter @openministry/app build
```

No Next.js 16 (`node_modules/next/dist/docs/01-app/03-api-reference/06-cli/next.md`), as métricas de tamanho JS foram removidas da saída do `next build`. Use o script abaixo para medir raw, gzip e brotli de todos os arquivos em `apps/app/.next/static` (separando `.map` dos totais de cliente e lendo `build-manifest.json` / `app-path-routes-manifest.json` quando presentes):

```bash
# Resumo em Markdown no terminal
bun scripts/performance/measure-chunks.ts

# Salvar baseline em diretório ignorado pelo git (test-results/)
bun scripts/performance/measure-chunks.ts --out test-results/perf/chunks-before.json

# Comparar novo build com baseline
bun scripts/performance/measure-chunks.ts \
  --baseline test-results/perf/chunks-before.json \
  --out test-results/perf/chunks-after.json \
  --markdown-out test-results/perf/chunks-diff.md
```

Opções úteis: `--next-dir <path>`, `--top <n>`, `--format json|markdown`, `--no-brotli`.

### Diagnóstico profundo de módulos (Turbopack)

Conforme `node_modules/next/dist/docs/01-app/02-guides/package-bundling.md` (Next.js 16.4+), para investigar qual import inflou um chunk ou rota:

```bash
cd apps/app
bunx next analyze --output --snapshot before
bunx next analyze export --snapshot before > ../../test-results/perf/bundle-graph.jsonl
```

## 2. Medir tempos de rotas (opcional, Playwright)

Suba o servidor local de produção em outro terminal:

```bash
bun --filter @openministry/app start -- -p 3100
```

### Apenas rotas públicas (padrão, sem credenciais)

Mede `/login`, `/signup` e `/brand` com 1 aquecimento e 3 medições (reporta mediana/p50 de wall, TTFB, FCP, LCP e transferência JS):

```bash
bun scripts/performance/measure-routes.ts --out test-results/perf/routes-public.json
```

### Incluindo rotas autenticadas

As credenciais seguem as mesmas variáveis de `apps/app/e2e/critical-authenticated-flows.spec.ts` (nunca passe senhas por flag CLI). Sem credenciais, as rotas autenticadas são apenas ignoradas e listadas no relatório.

```bash
# Via credenciais de usuário de teste (Bash/zsh)
E2E_USER_EMAIL="usuario@igreja.com" E2E_USER_PASSWORD="sua-senha-de-teste" \
  bun scripts/performance/measure-routes.ts \
  --routes /login,/calendar,/schedules,/songs,/settings \
  --out test-results/perf/routes-auth.json
```

No PowerShell:

```powershell
$env:E2E_USER_EMAIL = "usuario@igreja.com"
$env:E2E_USER_PASSWORD = "sua-senha-de-teste"
bun scripts/performance/measure-routes.ts --out test-results/perf/routes-auth.json
```

Alternativamente, aponte `PERF_STORAGE_STATE` para um arquivo `storageState` local gerado pelo Playwright (mantido fora do git).

Opções úteis: `--base-url <url>`, `--runs <n>`, `--warmup <n>`, `--wait-until load|domcontentloaded|networkidle`, `--viewport 390x844`, `--channel chrome`, `--require-auth`, `--skip-health-check`, `--format json|markdown`. Para hosts fora de loopback, exige `--allow-remote` (ou `PERF_ALLOW_REMOTE=1`).

> Parâmetros sensíveis de query string (`token`, `secret`, `password`, `key`, `code`, `session`, etc.) são redigidos automaticamente no relatório.

## 3. Testes unitários

Os testes cobrem bloqueio de hosts remotos, validação de rotas, redação de query params, estatísticas, leitura de `.next/static`, resiliência a manifests ausentes/inválidos, diff de baseline e formatação:

```bash
bun test scripts/performance/performance.test.ts
```

## 4. Boas práticas para comparações confiáveis

- Compare sempre builds de produção (`next build` + `next start`), nunca `next dev`.
- Cada medição abre um contexto limpo do navegador (mantendo o `storageState` de login apenas em memória, sem gravar cookies em disco) para que `jsTransferBytes` e tempos de pintura sejam comparáveis entre execuções.
- Mantenha máquina, viewport, `--runs`, `--warmup` e `--wait-until` idênticos entre antes/depois.
- Guarde JSON/Markdown gerados em `test-results/perf/` (já coberto por `.gitignore`).
- Nunca commite senhas, cookies, `storageState` ou relatórios com dados reais.
