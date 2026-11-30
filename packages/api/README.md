# @openministry/api — contrato v1

Router Hono portátil (Web Standard `Request`/`Response`), montado no Next em
`apps/app/src/app/api/v1/[[...route]]/route.ts` via `hono/vercel`. Zero imports de
`next/*` em `packages/core` e `packages/api`.

- Spec OpenAPI **3.1.0** gerada automaticamente: `GET /api/v1/openapi.json`
- Scalar: `/api/docs` (inclui a spec v1 e o schema do Better Auth)
- Health: `GET /api/v1/health`

## Fronteira arquitetural

- **Todo REST de negócio vive em `/api/v1/*`** (`packages/api` + `packages/core`).
- **Server Actions (`apps/app/src/app/actions/*`)** atuam apenas como BFF interno do frontend Next.js.
- **`apps/app/src/app/api/*` (fora de `v1/`)** mantém apenas infraestrutura e callbacks de terceiros: `auth/[...all]`, `health`, `docs`, `uploadthing`, `webhooks/*`, `jobs/*` e `workflows/*`. Não adicione novas rotas REST de domínio fora de `/api/v1/*`.

## Autenticação dual

| Canal | Credencial | Observação |
| :--- | :--- | :--- |
| Web | cookie da sessão Better Auth | RBAC da igreja define o acesso |
| Mobile/MCP | `Authorization: Bearer <token>` | exige escopo explícito por rota |
| Integrações | `X-API-Key: <key>` | mesmo conjunto de escopos do Bearer |

`ActorContext` = `{ userId, email, emailVerified?, organizationId, role, departmentIds, ledDepartmentIds, scopes, authType, impersonatorId?, requestId }`.
Escopos: `<module>:read`, `<module>:write`, `me:read`, `profile:write`, `platform:admin`.
RBAC é sempre avaliado **além** dos escopos — escopo nunca substitui permissão.
Rotas sem escopo mapeado são negadas (fail-closed). Papéis de igreja nunca
concedem `platform:admin`; essa permissão exige papel de plataforma real.
O prefixo `/api/v1` é aplicado com `basePath`, inclusive na spec.

## Envelopes

Sucesso: `{ "data": T, "meta"?: PageMeta }`. Erro:
`{ "error": { "code", "message", "details"?, "requestId" } }`.
`X-Request-Id` é sempre devolvido; códigos: `UNAUTHENTICATED`, `FORBIDDEN`,
`SCOPE_REQUIRED`, `TENANT_REQUIRED`, `TENANT_MISMATCH`, `NOT_FOUND`,
`VALIDATION_ERROR`, `CONFLICT`, `EXPIRED`, `RATE_LIMITED`,
`IMPERSONATION_ACTIVE`, `INTERNAL`.

## Endpoints

| Método | Rota | Tags / acesso |
| :--- | :--- | :--- |
| GET | `/me` | Identidade, org ativa, escopos efetivos |
| POST | `/me/context` | Trocar igreja ativa (membro da org) |
| GET | `/invitations` | Admin da igreja |
| POST | `/invitations` | Admin; TTL 7 dias; rate limit 5/min |
| POST | `/invitations/{id}/accept` | Destinatário (sem `email` no corpo; usa e-mail verificado da sessão) |
| POST | `/invitations/{id}/cancel` | Admin da igreja |
| POST | `/invitations/{id}/resend` | Admin; renova TTL |
| POST | `/onboarding/profile` | Perfil inicial (telefone BR + aniversário) |
| POST | `/onboarding/tour` | Marcar tour como concluído |
| GET | `/permissions/catalog` | Catálogo RBAC + escopos da API |
| GET | `/permissions/me` | Política efetiva do ator |
| GET | `/settings` | Igreja + perfil + preferências + módulos |
| PATCH | `/settings/church` | Admin da igreja |
| PATCH | `/settings/preferences` | Qualquer membro |
| PATCH | `/settings/modules/{moduleKey}` | Admin da igreja |
| GET | `/platform/organizations` | `manage-organizations` |
| GET | `/platform/plans` | `manage-plans` |
| PATCH | `/platform/organizations/{id}/plan` | `manage-plans` |
| GET | `/platform/whatsapp` | `manage-integrations` (segredos mascarados) |
| POST | `/platform/whatsapp` | `manage-integrations` |
| DELETE | `/platform/whatsapp/{id}` | `manage-integrations` |
| GET | `/platform/audit` | `read-audit` (paginação) |
| POST | `/platform/impersonation` | Super Admin com `manage-operators` ou admin de igreja só para `member`; cookie `HttpOnly`, sem token no JSON; rate limit 5/min |
| POST | `/platform/impersonation/stop` | Sessão impersonada |

## Onda 2 — Base Ministerial

| Método | Rota | Escopo Bearer/API Key | Regra |
| :--- | :--- | :--- | :--- |
| GET | `/people` | `people:read` | Busca, departamento, vínculo com conta, mês de aniversário |
| POST | `/people` | `people:write` | Admin; aceita pré-cadastro sem conta |
| GET | `/people/{id}` | `people:read` | Ficha ministerial; campos privados só para admin/líder/titular |
| PATCH | `/people/{id}` | `people:write` | Admin; conta vinculada só atualiza telefone/aniversário |
| DELETE | `/people/{id}?force=` | `people:write` | Admin; exige `force` para desvincular |
| POST | `/people/{id}/link` | `people:write` | Admin; impede duplo vínculo |
| GET | `/people/mood/overview` | `people:read` | Só líderes/admins; reasons e care restritos |
| GET/POST | `/people/{id}/mood`, `/people/mood` | `people:read`/`people:write` | Cuidado pastoral: líder, admin ou o próprio membro |
| GET/POST | `/departments` | `departments:read`/`departments:write` | Toggle de ensaios = `department_module(rehearsals)` |
| PATCH/DELETE | `/departments/{id}` | `departments:write` | Admin ou líder; exclusão só admin |
| POST/DELETE | `/departments/{id}/members` | `departments:write` | Líder define membro; `isLeader` só admin |
| PATCH | `/departments/{id}/leader` | `departments:write` | Somente admin |
| PATCH | `/departments/{id}/modules/{moduleKey}` | `departments:write` | Requer módulo ativo na igreja; bloqueia impersonação |
| PATCH | `/departments/{id}/members/{personId}/experience` | `departments:write` | Níveis privados: só líder/admin |
| GET/PUT | `/availability/weekly` | `availability:read`/`availability:write` | Grade de 7 dias; upsert em lote |
| GET/POST | `/availability/unavailability` | `availability:read`/`availability:write` | Exceções por data; razões privadas |
| DELETE | `/availability/unavailability/{id}` | `availability:write` | Isolado por organizationId + personId |
| GET | `/availability/team` | `availability:read` | Agregado para escalas; líder nunca vê a razão |

Todas as queries Drizzle dos três domínios filtram por `organizationId`; tabelas
relacionais sem essa coluna (`department_member`, `department_member_function`,
`person_availability`, `person_unavailability`, `person_mood`) são sempre
alcançadas por join com a tabela pai do tenant.

## Onda 3 — Cultos, Escalas, Cronograma e Ensaios

| Método | Rota | Escopo | Regra |
| :--- | :--- | :--- | :--- |
| GET/POST | `/events` | `events:read`/`events:write` | Janela `from`/`to`, módulo `agenda` ativo; criação só admin/líder do departamento |
| GET | `/calendar/events` | `events:read` | Mesmo filtro de janela da agenda |
| GET/PATCH/DELETE | `/events/{id}` | `events:read`/`events:write` | `?scope=single\|series`: pontual vira `isOverride`; série atualiza/apaga todas |
| GET | `/schedules?eventId=` | `schedules:read` | Alocações + resposta + substituição do evento |
| GET | `/schedules/month?from=&to=` | `schedules:read` | Grade mensal para montagem de escalas |
| POST/DELETE | `/schedules/assignments` · `/schedules/assignments/{id}` | `schedules:write` | Só admin/líder; bloqueia pessoa indisponível na data |
| POST | `/schedules/assignments/{id}/response` | `schedules:write` | Confirma/recusa em 1 toque: titular ou liderança |
| POST/PATCH | `/schedules/assignments/{id}/substitution` · `/schedules/substitutions/{id}` | `schedules:write` | Pedido/resposta; aceite substitui o alocado |
| GET | `/plans/{eventId}` | `plans:read` | Itens com horários calculados (seções não avançam o relógio) |
| POST/PATCH/DELETE | `/plans/{eventId}/items`, `/plans/items/{id}`, `/plans/{eventId}/order` | `plans:write` | Builder; exige módulo `schedules` ativo e liderança/admin |
| GET/POST/DELETE | `/plans/templates`, `/plans/{eventId}/template`, `/plans/templates/{id}` | `plans:read|write` | Templates reutilizáveis por igreja |
| GET/POST | `/plans/{eventId}/export`, `/plans/{eventId}/import` | `plans:read|write` | JSON v1; import sem vínculo de pessoas |
| GET | `/plans/{eventId}/pdf` | `plans:read` | Stream PDF síncrono autenticado do cronograma |
| POST | `/plans/{eventId}/share`, `/plans/{eventId}/pdf` | `plans:write` | Token público (renovação/revogação) e job PDF via `JobPort` |
| GET | `/share/plans/{token}` | público | Só campos litúrgicos; token ativo e com até 365 dias |
| GET | `/share/plans/{token}/pdf` | público | PDF do cronograma compartilhado (exige `allowPdf`, rate limit por IP) |
| GET | `/calendar/feed/{token}` | público | Feed ICS pessoal por token (rate limit por IP, ETag/304, `noindex`) |
| GET/POST/PATCH/DELETE | `/rehearsals`, `/rehearsals/{id}` | `rehearsals:read\|write` | Exige módulo ativo na igreja **e** no departamento |
| GET/PUT/POST | `/departments/{id}/rehearsals/alerts` | `rehearsals:read\|write` | Regras de lembrete de ensaio do departamento (POST restaura padrão) |
| GET/POST | `/rehearsals/{id}/attendance` | `rehearsals:read|write` | Presença (marcação só líder/admin) |

Todas as queries usam `organizationId`; tabelas sem a coluna (`event_plan_item`,
`schedule`, `schedule_assignment`, `event_department`, `rehearsal_song`) são
alcançadas por join com `event`. As tabelas novas
(`schedule_assignment_response`, `schedule_substitution_request`,
`rehearsal_attendance`) estão na migration `0040_wave3_schedule_rehearsal.sql`
com RLS por `current_user_org_ids()`.

## Onda 4 — Louvor & Repertório (`songs`)

| Método | Rota | Escopo | Regra |
| :--- | :--- | :--- | :--- |
| GET | `/songs` | `music:read` | Busca por `search`/`tone`/`tag`/`collection`, ordenação por `title`/`sortOrder` |
| GET | `/songs/collections` | `music:read` | Coleções distintas da igreja |
| GET | `/songs/usage`, `/songs/{id}/usage` | `music:read` | Resumo de uso nos cultos e histórico recente |
| GET | `/songs/{id}` | `music:read` | Detalhe do catálogo |
| POST | `/songs` | `music:write` | Admin ou líder de departamento com módulo `music` ativo |
| PATCH/DELETE | `/songs/{id}` | `music:write` | Admin (política `updateSong`/`deleteSong` da igreja) |
| PUT | `/songs/order` | `music:write` | Reordenação por `sortOrder` |
| GET | `/songs/search-online` | `music:write` | Busca via `LyricsSearchPort` (Vagalume/LRCLIB no adapter); sem URL do cliente |
| POST | `/songs/import-online` | `music:write` | Importa resultado validado para o catálogo |
| POST | `/songs/{id}/transpose` | `music:read` | Transposição por `tone` ou `semitones` (cifras puras, sem Next) |
| GET | `/songs/{id}/arrangements` | `music:read` | Notas/formação só dos departamentos acessíveis |
| POST | `/songs/{id}/notes` | `music:write` | Notas de seção: líder do departamento ou admin |
| POST | `/songs/{id}/formation` | `music:write` | Formação: líder/admin; `functionId` precisa pertencer ao departamento |
| GET | `/songs/{id}/stage` | `music:read` | Payload leve do Modo Palco (seções, notas, formação, `version`) |
| GET | `/songs/offline` | `music:read` | Catálogo offline-friendly com `updatedAt`/`version` para cache |

Todas as consultas e vínculos (`songSectionNote`, `songFormationFunction`) filtram
por `organizationId`; o adaptador usa `escapeLikePattern` no `ilike` e short-circuit
em `inArray([])`. Nenhuma migration nova: o schema existente em `packages/db`
já cobre catálogo, notas e formação.

## Onda 5 — Comunicação, Tarefas, Bíblia, Jobs & Mídia

| Área | Rotas | Escopo |
| :--- | :--- | :--- |
| Comunicação | \`GET /notifications\`, \`GET /notifications/unread-count\`, \`POST /notifications/{id}/read\`, \`POST /notifications/read-all\` | \`communication:read\` / \`communication:write\` |
| Comunicação | \`POST /announcements\`, \`GET/POST/DELETE /communication/templates\`, \`GET /communication/logs/whatsapp\`, \`GET /communication/whatsapp/logs\`, \`GET /communication/logs/emails\`, \`POST /communication/whatsapp/{id}/retry\` | \`communication:read\` / \`communication:write\` |
| Offline | \`GET /offline-data\` | \`me:read\` | Pacote offline consolidado do membro autenticado |
| Tarefas | \`GET/POST /tasks\`, \`GET/PATCH/DELETE /tasks/{id}\`, \`POST /tasks/{id}/status\`, \`POST /tasks/{id}/pin\`, \`PUT /tasks/order\`, \`GET /tasks/{id}/audit\` | \`tasks:read\` / \`tasks:write\` |
| Bíblia | \`GET /bible/verse-of-the-day\` | \`bible:read\` |
| Jobs | \`GET /jobs\`, \`GET/DELETE /jobs/{id}\` | \`jobs:read\` / \`jobs:write\` |
| Mídia | \`GET /media\`, \`GET/DELETE /media/{id}\` | \`media:read\` / \`media:write\` |

Tarefas \`personal\` são visíveis/editáveis apenas pelo criador/assignee (nem
admin vê as pessoais de terceiros); \`department\` respeita \`individual\` vs
\`shared\` e liderança; URLs aceitam só \`http:\`/\`https:\`. Disparos exigem
módulo \`announcements\`, papéis de envio, \`requireNotImpersonating\` e rate limit.
Ports injetados: \`MailerPort\`, \`WhatsappPort\`, \`PushPort\`, \`WorkflowPort\`,
\`YouVersionPort\`, \`StoragePort\`, \`JobRepositoryPort\` e \`JobPort\` (PDF).

**Bearer/API Key:** \`Authorization: Bearer <JWT>\` ou \`X-API-Key\` é verificado
contra \`schema.jwks\` (audience \`openministry\`) e o vínculo ativo em
\`schema.member\`; \`org_id\` do token nunca é confiado sem membership real.
Escopos vêm do token; token sem escopo recebe 403 nas rotas protegidas.

**Scalar:** \`/api/docs\` carrega o bundle local em \`/api/docs/scalar.js\` (sem
CDN e sem afrouxar a CSP global), com \`persistAuth\` e fontes v1 + Better Auth.

## Estado da ponte Next

Adaptadores Drizzle reais em `apps/app/src/api/v1/adapters/drizzle.ts` persistem
auth/convites/onboarding, organizations/settings (incluindo `user_api_preference`,
migration `0039`), permissões/módulos reais do banco, plataforma, auditoria em
`platform_audit_log` e segredos WhatsApp cifrados (`encryptSecret`). Rate limit
usa Redis Upstash compartilhado quando configurado, senão um store process-wide
único — nunca um limitador novo por requisição. Repositórios em memória de
`@openministry/core` continuam apenas como fakes unitários; `createV1Context`
não os usa. Origens CORS são deny-by-default e vêm da mesma lista confiável do
Better Auth. Em produção, rotas `/platform/*` ficam fora da spec pública para
quem não é Super Admin.
