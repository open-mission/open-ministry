# @openministry/api — contrato v1

Router Hono portátil (Web Standard `Request`/`Response`), montado no Next em
`apps/app/src/app/api/v1/[[...route]]/route.ts` via `hono/vercel`. Zero imports de
`next/*` em `packages/core` e `packages/api`.

- Spec OpenAPI **3.1.0** gerada automaticamente: `GET /api/v1/openapi.json`
- Scalar: `/api/docs` (inclui a spec v1, a legada e o schema do Better Auth)
- Health: `GET /api/v1/health`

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
