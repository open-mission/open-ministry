<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": true` in the root `turbo.json` or `turbo.jsonc` to opt in; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->

## Design System Santuário — regras obrigatórias para UI

**Nunca inferir padrão visual lendo telas antigas.** A fonte da verdade é o
arquivo de design `new-open-ministry.pen`, traduzido em `DESIGN.md` e nos tokens
de `packages/ui/src/styles/santuario-tokens.css`.

**Moldes oficiais (Golden References)** — copie a estrutura destas telas, não de
outras:

| Tela | Molde |
| :--- | :--- |
| Home (painel) | `apps/app/src/components/home/desktop-home-view.tsx` + `app/(app)/page.tsx` |
| Agenda | `apps/app/src/app/(app)/calendar/page.tsx` |
| Escalas | `apps/app/src/app/(app)/schedules/page.tsx` |
| Configurações | `apps/app/src/app/(app)/settings/page.tsx` |
| Louvor | `apps/app/src/app/(app)/songs/page.tsx` |
| Detalhe de evento | `apps/app/src/app/(app)/events/[eventId]/page.tsx` |

**Primitivos obrigatórios:**

- Cabeçalho: `PageHeaderScaffold` (`components/app/page-header-scaffold.tsx`) ou
  `EditorialHeader` (`components/app/editorial-header.tsx`).
- Navegação secundária: `DomainSubtabs` (`components/app/domain-subtabs.tsx`).
- Indicadores de topo: `StatStrip` (`components/app/stat-strip.tsx`).
- Modais: `ResponsiveDialog` / `ResponsiveAlertDialog` (padrão híbrido desta
  seção), nunca `Dialog` cru do Radix sem o wrapper responsivo.
- Rota nova ou pesada: `loading.tsx` próprio.

**Proibições:**

- Zero cor literal (`bg-slate-*`, `text-gray-*`, `#RRGGBB`, `rgb()`): use só os
  tokens semânticos `santuario-*`, cobertos por
  `components/design-system/__tests__/santuario-tokens.test.ts`.
- Não adicione entradas em
  `components/design-system/__tests__/hardcoded-colors.baseline.json` — o arquivo
  existe apenas para dívida legada.
- Não copie estrutura visual de arquivos marcados `@deprecated` (ex.:
  `native-calendar.tsx`, `announcements-console.tsx`, `availability-editor.tsx`).
- Em telas redesignadas, a tela não importa `@/app/actions`: dados de leitura e
  mutação vêm da API v1 (`packages/api` + `packages/core`, servida em
  `/api/v1/*`). Server Actions seguem apenas como BFF fino de formulários SSR
  nunca como fonte de dados de uma tela migrada.

## Arquitetura & Fonte Única

- **Nunca mantenha duas cópias reais do mesmo arquivo** entre `features/` e
  `app/actions/`, `lib/` ou `components/`. Escolha um local canônico por domínio
  e, somente quando estritamente necessário para compatibilidade, deixe um
  re-export fino (1–5 linhas) apontando para ele. Antes de apagar uma cópia,
  confirme com `grep` que não há imports ativos; se houver, redirecione-os.
- **Schema e migrations** vivem exclusivamente em `packages/db`
  (`@openministry/db`); `apps/app/src/db` apenas re-exporta. **Componentes base
  de UI** vivem exclusivamente em `packages/ui` (`@openministry/ui`).
- **Fronteira da API (`/api/v1/*` vs Server Actions vs `/api/*`):**
  - Todo endpoint REST de negócio (autenticado ou público por token, incluindo
    feeds e PDFs) vive exclusivamente em `packages/api` + `packages/core` e é
    servido sob `/api/v1/*` com escopo explícito em `scope.ts` e spec OpenAPI
    3.1 automática (`/api/v1/openapi.json`).
  - `apps/app/src/app/actions/` atua apenas como BFF interno de formulários e
    mutações SSR/Next.js (`revalidatePath`/`redirect`).
  - `apps/app/src/app/api/` fora de `v1/` fica restrito à infraestrutura
    (`auth/[...all]`, `health`, `docs`, `uploadthing`, `webhooks/*`, `jobs/*`,
    `workflows/*`). Nunca crie novas rotas REST de domínio soltas em `/api/*`.
- **Tamanho:** fatie novos arquivos/componentes antes de ultrapassar ~450–500
  linhas ou acumular estado excessivo (muitos `useState`/responsabilidades).

## Git Flow

Este projeto segue o Git Flow. Respeite estas regras em qualquer alteração:

- **`main` é a branch de releases.** Recebe apenas código estável, por merge da
  `develop` com `--no-ff`. Não desenvolva nem faça commits diretos nela.
- **`develop` é a branch de integração.** É onde o desenvolvimento em andamento
  vive e de onde as branches de trabalho partem.
- **Crie uma branch separada para cada tarefa**, sempre a partir da `develop`:
  - `feature/<nome>` para novas funcionalidades;
  - `fix/<nome>` para correções;
  - `chore/<nome>` para manutenção, ferramentas e documentação.
- Ao terminar, faça merge da branch na `develop` com `--no-ff` e remova a branch
  de trabalho.
- **Commits e PRs são sempre em inglês**, mesmo que a conversa do time seja em
  português. A convenção completa está em `CONTRIBUTING.md`.
- **Commits seguem Conventional Commits** (`feat:`, `fix:`, `chore:`, `docs:` etc.),
  com sujeito em inglês, no imperativo e sem ponto final. Nunca reescreva o
  histórico já publicado para traduzi-lo.
- **Título e descrição de PR em inglês**, no formato Conventional Commits, usando
  o template `.github/pull_request_template.md`. O CI valida o título.
- **Antes de finalizar**, rode `bun run lint`, `bun run typecheck`,
  `bun run test` e, quando a mudança afetar build/configuração, `bun run build`.
- **Para publicar uma release:** faça merge da `develop` na `main` com `--no-ff`
  e, se possível, crie uma tag de versão (`vX.Y.Z`).

## Skills de Design (craft)

O projeto usa o pacote de skills `diego3g/craft`, instalado em `.agents/skills/` na raiz do repositório. `.agents/` e `skills-lock.json` estão no `.gitignore`: as skills são locais da máquina, não entram em commit e não aparecem em `git status`.

| Skill | Quando usar |
| :--- | :--- |
| `craft` | Criar, desenhar ou redesenhar página, tela, fluxo ou elemento de UI. É a porta de entrada — aciona as demais nos pontos certos. |
| `craft-setup` | Projeto sem `DESIGN.md` na raiz: definir marca, estilo e diretrizes antes de desenhar. |
| `craft-explore` | Quando a direção está aberta: gerar 2+ opções de layout/abordagem para escolha. |
| `craft-critique` | Revisar e polir uma tela existente ("parece carregada", "não está bom ainda") antes de mostrar ou entregar para código. |
| `craft-states` | Garantir todos os estados: loading, erro, vazio, dados longos, mobile, permissões diferentes. |
| `craft-system` | Design system, tokens e componentes — criar, alterar ou auditar consistência. |
| `craft-sync` | Sincronizar o design system que já existe em código (`packages/ui`, tokens) com a ferramenta de design. |
| `using-craft` | Orquestrador: consultar no início de qualquer tarefa que mexa em UI. |

Regras:
- **Antes de desenhar uma tela nova**, verifique se existe `DESIGN.md` na raiz; se não houver, use `craft-setup` em vez de inventar estilo.
- **Sempre cobrir estados** com `craft-states` antes de considerar a tela pronta — o padrão de diálogos responsivos desta seção continua valendo.
- **Respeite o design system existente**: componentes de `packages/ui` e tokens são a fonte da verdade; `craft-sync` é o caminho para trazê-los, não recriar estilos soltos.
- **Worktrees novas não herdam `.agents/skills/`** (é gitignored). Antes de trabalhar em UI numa worktree, rode na raiz dela:
  ```bash
  npx skills add diego3g/craft
  ```
- **Skills rodam com permissões totais do agente.** Leia o `SKILL.md` da skill antes de usá-la em tarefa que escreva ou apague arquivos — o scanner da CLI já sinalizou `craft-system` como risco médio.

## Padrão de Diálogos e Formulários (Desktop vs Mobile)

Todo modal de formulário (criação/edição), confirmação ou visualização de detalhes deve ser responsivo, seguindo o **Padrão Híbrido com visual unificado**:
- **No Desktop (`>= 768px`)**: renderize `Dialog` / `DialogContent` centralizado com largura proporcional (`sm:max-w-lg` ou `sm:max-w-2xl`) e overflow vertical contido (`max-h-[85vh] overflow-y-auto`).
- **No Mobile (`< 768px`)**: o padrão é `Drawer` / `DrawerContent` (bottom-sheet via `vaul`) ancorado na parte inferior, com área de toque mínima de 44px (`min-h-[44px]`), header com `!text-left` e container de rolagem suave (`max-h-[85vh] overflow-y-auto [-webkit-overflow-scrolling:touch]`). Drawers aninhados são suportados de forma limpa: um `Drawer` renderizado dentro de outro `DrawerContent` vira automaticamente um `NestedRoot`, sem desmontar o pai.
- **Exceção — handoffs encadeados**: quando um modal abre outro modal em sequência (ex.: `ImportSongDialog` -> `SongFormDialog`), use `Sheet` com `side="bottom"` em vez de `Drawer`. O `Sheet` compartilha o mesmo visual de bottom-sheet (`rounded-t-xl` e `max-h-[85dvh]`, definidos em `@openministry/ui`) e oferece transições de foco/desmontagem do Radix sem gesto de arrastar, evitando conflitos entre o swipe do `vaul` e a troca de foco entre os dois modais.
- **Fonte dos componentes**: `@/components/ui/*` são apenas re-exports finos de `@openministry/ui`; a implementação (e a fonte da verdade visual) vive em `packages/ui`.
- **Detecção de Dispositivo**: utilize o hook `useIsMobile()` de `@/hooks/use-mobile` (re-export de `@openministry/ui/hooks/use-mobile`).

## Bancos de Dados e Migrations (Neon)

Bancos deste projeto (identificadores públicos — **nunca** credenciais):

- **Produção / aplicação:** projeto Neon `open-ministry` (`delicate-firefly-32175564`), branch `development` (`br-holy-truth-bb9hmcnq`). É o banco com o schema completo e o histórico de migrations corrente.
- **Snapshot legado:** projeto `divine-snow-54254303` (`OpenMinistry`, branch `production`) está congelado em 07/11/2026 e **não** é usado pela aplicação. Nunca aplicar migration nele pensando que é produção.
- O banco local do `dev:local` continua sendo o Postgres do `docker-compose` com `NEON_LOCAL=true`.

Regras:

- **Antes de qualquer `bun run db:migrate`**, rode `bun run db:status`. Ele mostra host, database, role, quantas migrations estão aplicadas, quais estão pendentes e se há hash no banco sem arquivo no repositório. É somente leitura e não imprime a connection string.
- Em automação/verificação use `bun run db:status -- --check`: sai com código `1` quando há migration pendente ou histórico divergente.
- Se aparecer `unknownApplied`, **pare** e reconcilie o histórico antes de migrar — não aplique migrations "no escuro".
- A URL do banco vem sempre do `.env`/ambiente; nunca cole connection string em comando, issue, PR ou log.
- Migrations são imutáveis depois de aplicadas: correção entra como novo arquivo.

## Notas de Versão e Modal de Novidades (Changelog)

Sempre que uma nova release for preparada ou publicada:
- **Atualize `apps/app/src/config/release-notes.ts`**:
  - Incremente `CURRENT_APP_VERSION` correspondente à versão da release (ex: `1.2.0`).
  - Adicione a nova entrada em `RELEASE_NOTES` no topo da lista.
  - **Agrupe as novidades por módulo** (ex: *Módulo de Tarefas & Demandas*, *Módulo de Músicas & Repertório*, *Cuidado Pastoral & Plataforma* etc.).
  - **Linguagem acessível e sem jargões**: NUNCA utilize referências a aplicativos ou termos obscuros de terceiros (como "estilo Things 3" ou termos internos de tecnologia). Descreva claramente o benefício prático e a funcionalidade para os membros e líderes da igreja.
  - No Desktop, o modal exibe layout horizontal de 2 colunas se houver múltiplos módulos/itens, e no Mobile mantém o Drawer fluido com bottom-sheet.
- **Atualize a versão** no `package.json` da raiz e no `apps/app/package.json`.

## ui-sdk

Antes de usar `ui-sdk`, siga a skill `ui-sdk` se ela estiver instalada e leia
`node_modules/@ui-sdk/react/docs/llms.txt`. Para criar um novo componente,
pesquise em `node_modules/@ui-sdk/react/docs/core.md` por título (heading) e
leia também `rendering.md`, que fica ao lado dele.


