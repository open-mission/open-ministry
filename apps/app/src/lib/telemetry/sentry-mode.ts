/**
 * Sentry só roda em produção.
 *
 * Em desenvolvimento, testes e builds locais o SDK carrega integrações pesadas
 * (console, métricas de runtime, replays, upload de sourcemaps) que não são
 * necessárias e consomem memória/CPU. Em produção o comportamento segue igual.
 */
export function isSentryRuntimeEnabled(
  nodeEnv: string | undefined = process.env.NODE_ENV,
): boolean {
  return nodeEnv === "production";
}

/**
 * O plugin de build (sourcemaps) só entra quando há credencial de upload.
 * Sem `SENTRY_AUTH_TOKEN` — como em `next build` local ou no CI de PR — o
 * build não paga o custo de instrumentar e processar sourcemaps do Sentry.
 */
export function isSentryBuildEnabled(
  env: { NODE_ENV?: string; SENTRY_AUTH_TOKEN?: string } = process.env,
): boolean {
  return (
    env.NODE_ENV === "production" &&
    Boolean(env.SENTRY_AUTH_TOKEN?.trim())
  );
}
