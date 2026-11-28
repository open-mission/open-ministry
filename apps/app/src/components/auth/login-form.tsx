"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { EyeIcon, EyeOffIcon, FingerprintIcon, Loader2Icon } from "lucide-react";

import {
  signInAction,
  type AuthFormState,
} from "@/app/actions/auth";
import { FormAlert } from "@/components/auth/form-alert";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { SubmitButton } from "@/components/auth/submit-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { withRedirect } from "@/lib/redirects";

type LoginFormProps = {
  redirectTo?: string;
  initialError?: string;
};

export function LoginForm({ redirectTo, initialError }: LoginFormProps) {
  const router = useRouter();
  const [state, formAction] = useActionState<AuthFormState, FormData>(
    signInAction,
    initialError ? { error: initialError } : undefined,
  );
  const [lastMethod, setLastMethod] = useState<string | null>(null);
  const [passkeyPending, setPasskeyPending] = useState(false);
  const [passkeyError, setPasskeyError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    try {
      const method = authClient.getLastUsedLoginMethod();
      if (method) {
        queueMicrotask(() => {
          setLastMethod(method);
        });
      }
    } catch {
      // Ignora erro caso o cookie não esteja presente ou inválido
    }
  }, []);

  async function handlePasskeySignIn() {
    setPasskeyPending(true);
    setPasskeyError(null);

    try {
      const res = await authClient.signIn.passkey({
        autoFill: false,
      });

      if (res?.error) {
        setPasskeyPending(false);
        setPasskeyError(
          res.error.message ||
            "Não foi possível entrar com a chave de acesso. Verifique se o dispositivo possui uma passkey cadastrada.",
        );
        return;
      }

      router.push(redirectTo || "/");
      router.refresh();
    } catch (err: unknown) {
      setPasskeyPending(false);
      setPasskeyError(
        err instanceof Error
          ? err.message
          : "Erro ao autenticar com chave de acesso.",
      );
    }
  }

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="Modo de acesso"
        className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-editorial-paper p-1"
      >
        <span
          role="tab"
          aria-selected="true"
          className="flex min-h-11 items-center justify-center rounded-lg bg-card text-sm font-semibold text-foreground shadow-2xs"
        >
          Entrar
        </span>
        <Link
          role="tab"
          aria-selected="false"
          href={withRedirect("/signup", redirectTo)}
          className="flex min-h-11 items-center justify-center rounded-lg text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          Criar conta
        </Link>
      </div>

      <div className="space-y-2">
        <p className="text-[11px] font-semibold tracking-[0.16em] text-primary uppercase">
          Acesso
        </p>
        <h1 className="font-heading text-3xl leading-tight tracking-tight sm:text-4xl">
          Bem-vindo de volta
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Acesse suas escalas, ensaios e a rotina da igreja.
        </p>
      </div>

      <div className="space-y-3">
        <GoogleSignInButton
          redirectTo={redirectTo}
          isLastUsed={lastMethod === "google"}
        />

        <Button
          type="button"
          variant="outline"
          size="lg"
          className="relative h-11 w-full bg-editorial-paper/60 hover:bg-editorial-paper"
          onClick={handlePasskeySignIn}
          disabled={passkeyPending}
        >
          {passkeyPending ? (
            <Loader2Icon className="animate-spin" data-icon="inline-start" />
          ) : (
            <FingerprintIcon className="size-4" data-icon="inline-start" />
          )}
          <span className="truncate">
            {passkeyPending
              ? "Autenticando chave..."
              : "Entrar com chave de acesso (Passkey)"}
          </span>
          {lastMethod === "passkey" && !passkeyPending ? (
            <Badge
              variant="secondary"
              className="ml-auto text-[11px] font-medium tracking-wide uppercase"
            >
              Último usado
            </Badge>
          ) : null}
        </Button>

        {passkeyError ? <FormAlert>{passkeyError}</FormAlert> : null}

        <div className="flex items-center gap-3 pt-2">
          <span className="h-px flex-1 bg-border" />
          <span className="text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
            ou com email e senha
          </span>
          <span className="h-px flex-1 bg-border" />
        </div>
      </div>

      <form action={formAction} className="space-y-5">
        <input type="hidden" name="redirectTo" value={redirectTo ?? ""} />

        <FieldGroup>
          <Field data-invalid={Boolean(state?.fieldErrors?.identifier ?? state?.fieldErrors?.email)}>
            <div className="flex items-center justify-between gap-3">
              <FieldLabel htmlFor="identifier">Email ou nome de usuário</FieldLabel>
              {lastMethod === "email" ? (
                <Badge
                  variant="secondary"
                  className="text-[11px] font-medium tracking-wide uppercase"
                >
                  Último usado
                </Badge>
              ) : null}
            </div>
            <Input
              id="identifier"
              name="identifier"
              type="text"
              autoComplete="username"
              placeholder="voce@igreja.com ou @usuario"
              className="h-11 bg-card"
              aria-invalid={Boolean(state?.fieldErrors?.identifier ?? state?.fieldErrors?.email)}
              required
            />
            <FieldError
              errors={(state?.fieldErrors?.identifier ?? state?.fieldErrors?.email)?.map(
                (message) => ({
                  message,
                }),
              )}
            />
          </Field>

          <Field data-invalid={Boolean(state?.fieldErrors?.password)}>
            <div className="flex items-center justify-between gap-3">
              <FieldLabel htmlFor="password">Senha</FieldLabel>
            </div>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Sua senha"
                className="h-11 bg-card pr-11"
                aria-invalid={Boolean(state?.fieldErrors?.password)}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                onMouseDown={(event) => event.preventDefault()}
                aria-label={showPassword ? "Ocultar senha" : "Exibir senha"}
                title={showPassword ? "Ocultar senha" : "Exibir senha"}
                className="absolute inset-y-0 right-0 flex h-11 w-11 items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                {showPassword ? (
                  <EyeOffIcon className="size-4" aria-hidden="true" />
                ) : (
                  <EyeIcon className="size-4" aria-hidden="true" />
                )}
              </button>
            </div>
            <FieldError
              errors={state?.fieldErrors?.password?.map((message) => ({
                message,
              }))}
            />
          </Field>
        </FieldGroup>

        {state?.error ? <FormAlert>{state.error}</FormAlert> : null}

        <SubmitButton
          className="h-11 w-full"
          pendingLabel="Entrando..."
          size="lg"
        >
          Entrar no OpenMinistry
        </SubmitButton>
      </form>

      <FieldDescription className="text-center text-sm">
        Ainda não tem uma conta?{" "}
        <Link
          href={withRedirect("/signup", redirectTo)}
          className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
        >
          Criar minha igreja
        </Link>
      </FieldDescription>
    </div>
  );
}
