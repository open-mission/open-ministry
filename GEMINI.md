# Regras e Diretrizes do Projeto (OpenMinistry)

Leia `AGENTS.md` (raiz) e `DESIGN.md` antes de iniciar qualquer tarefa.

## Fluxo obrigatório antes de criar ou refatorar interface

1. **Pare e inspecione.** Antes de escrever JSX/TSX, abra `DESIGN.md` e o molde
   oficial indicado em `AGENTS.md` (Home, Agenda, Escalas, Configurações, Louvor)
   para alinhar espaçamento, tipografia, hierarquia de cabeçalho e tokens.
2. **Reutilize antes de criar.** Verifique `apps/app/src/components/app/` e
   `apps/app/src/components/design-system/`: `PageHeaderScaffold`,
   `EditorialHeader`, `DomainSubtabs`, `StatStrip`, `ResponsiveDialog`.
3. **Confira os tokens.** Nenhum hex, `rgb()` ou cor padrão do Tailwind (`gray`,
   `zinc`, `slate`, `blue`) pode entrar; o teste
   `components/design-system/__tests__/santuario-tokens.test.ts` barra isso.
4. **Confira a camada de dados.** Tela já migrada lê e grava pela API v1
   (`/api/v1/*`), não por `@/app/actions`.
5. **Entregue com o checklist abaixo preenchido.**

## Checklist de entrega de UI

- [ ] Segue o visual Santuário (`DESIGN.md`), não o layout legado
- [ ] Funciona em mobile e desktop (`ResponsiveDialog`, mobile-first)
- [ ] Rota nova tem `loading.tsx`
- [ ] Passa em `santuario-tokens.test.ts` sem alterar o baseline
- [ ] `bun run lint`, `typecheck`, `test` e `build` verdes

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
- **Commits seguem Conventional Commits** (`feat:`, `fix:`, `chore:`, `docs:` etc.).
- **Antes de finalizar**, rode `bun run lint`, `bun run typecheck` e
  `bun run build`.
- **Para publicar uma release:** faça merge da `develop` na `main` com `--no-ff`
  e, se possível, crie uma tag de versão (`vX.Y.Z`).

## Padrão de Diálogos e Formulários (Desktop vs Mobile)

Todo modal de formulário (criação/edição), confirmação ou visualização de detalhes deve ser responsivo:
- **No Desktop (`>= 768px`)**: renderize `Dialog` / `DialogContent` centralizado com largura proporcional (`sm:max-w-lg` ou `sm:max-w-2xl`) e overflow vertical contido (`max-h-[85vh] overflow-y-auto`).
- **No Mobile (`< 768px`)**: renderize `Drawer` / `DrawerContent` (bottom-sheet via `vaul`) ancorado na parte inferior com área de toque mínima de 44px (`min-h-[44px]`), header com `!text-left`, e container de rolagem suave (`max-h-[85vh] overflow-y-auto [-webkit-overflow-scrolling:touch]`).
- **Detecção de Dispositivo**: utilize o hook `useIsMobile()` de `@/hooks/use-mobile`.

## Notas de Versão e Modal de Novidades (Changelog)

Sempre que uma nova release for preparada ou publicada:
- **Atualize `apps/app/src/config/release-notes.ts`**:
  - Incremente `CURRENT_APP_VERSION` correspondente à versão da release (ex: `1.2.0`).
  - Adicione a nova entrada em `RELEASE_NOTES` no topo da lista.
  - **Agrupe as novidades por módulo** (ex: *Módulo de Tarefas & Demandas*, *Módulo de Músicas & Repertório*, *Cuidado Pastoral & Plataforma* etc.).
  - **Linguagem acessível e sem jargões**: NUNCA utilize referências a aplicativos ou termos obscuros de terceiros (como "estilo Things 3" ou termos internos de tecnologia). Descreva claramente o benefício prático e a funcionalidade para os membros e líderes da igreja.
  - No Desktop, o modal exibe layout horizontal de 2 colunas se houver múltiplos módulos/itens, e no Mobile mantém o Drawer fluido com bottom-sheet.
- **Atualize a versão** no `package.json` da raiz e no `apps/app/package.json`.

