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

`ActorContext` = `{ userId, email, organizationId, role, departmentIds, ledDepartmentIds, scopes, authType, impersonatorId?, requestId }`.
Escopos: `<module>:read`, `<module>:write`, `me:read`, `profile:write`, `platform:admin`.
RBAC é sempre avaliado **além** dos escopos — escopo nunca substitui permissão.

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
| POST | `/invitations/{id}/accept` | Destinatário (e-mail confere) |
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
| POST | `/platform/impersonation` | Super Admin/líder; auditado; rate limit 5/min |
| POST | `/platform/impersonation/stop` | Sessão impersonada |

## Estado da ponte Next

Identidade, memberships, igreja ativa e grants de plataforma vêm do banco real
via Better Auth + Drizzle em `apps/app/src/api/v1/deps.ts`. Os repositórios de
domínio são adaptadores em memória semeados com esses dados; a persistência das
mutações v1 ainda passa pelas Server Actions atuais até os adaptadores Drizzle
de `@openministry/core` entrarem na próxima iteração.
