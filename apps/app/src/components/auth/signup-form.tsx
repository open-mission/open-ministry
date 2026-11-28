"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { EyeIcon, EyeOffIcon } from "lucide-react";

import {
  signUpAction,
  type AuthFormState,
} from "@/app/actions/auth";
import { FormAlert } from "@/components/auth/form-alert";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { SubmitButton } from "@/components/auth/submit-button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { withRedirect } from "@/lib/redirects";

type SignUpFormProps = {
  redirectTo?: string;
};

export function SignUpForm({ redirectTo }: SignUpFormProps) {
  const [state, formAction] = useActionState<AuthFormState, FormData>(
    signUpAction,
    undefined,
  );
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="Modo de acesso"
        className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-editorial-paper p-1"
      >
        <Link
          role="tab"
          aria-selected="false"
          href={withRedirect("/login", redirectTo)}
          className="flex min-h-11 items-center justify-center rounded-lg text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          Entrar
        </Link>
        <span
          role="tab"
          aria-selected="true"
          className="flex min-h-11 items-center justify-center rounded-lg bg-card text-sm font-semibold text-foreground shadow-2xs"
        >
          Criar conta
        </span>
      </div>

      <div className="space-y-2">
        <p className="text-[11px] font-semibold tracking-[0.16em] text-primary uppercase">
          Primeiro passo
        </p>
        <h1 className="font-heading text-3xl leading-tight tracking-tight sm:text-4xl">
          Crie sua conta
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Em poucos minutos sua igreja terá um espaço para organizar pessoas,
          escalas e convites.
        </p>
      </div>

      <div className="space-y-5">
        <GoogleSignInButton
          redirectTo={redirectTo}
          label="Cadastrar com Google"
        />
        <div className="flex items-center gap-3">
          <span className="h-px flex-1 bg-border" />
          <span className="text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
            ou
          </span>
          <span className="h-px flex-1 bg-border" />
        </div>
      </div>

      <form action={formAction} className="space-y-5">
        <input type="hidden" name="redirectTo" value={redirectTo ?? ""} />

        <FieldGroup>
          <Field data-invalid={Boolean(state?.fieldErrors?.name)}>
            <FieldLabel htmlFor="name">Nome completo</FieldLabel>
            <Input
              id="name"
              name="name"
              type="text"
              autoComplete="name"
              placeholder="Como podemos chamar você?"
              className="h-10"
              aria-invalid={Boolean(state?.fieldErrors?.name)}
              required
            />
            <FieldError
              errors={state?.fieldErrors?.name?.map((message) => ({
                message,
              }))}
            />
          </Field>

          <Field data-invalid={Boolean(state?.fieldErrors?.username)}>
            <FieldLabel htmlFor="username">Nome de usuário (opcional)</FieldLabel>
            <Input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              placeholder="ex: pastorjoao"
              className="h-10"
              aria-invalid={Boolean(state?.fieldErrors?.username)}
            />
            <FieldDescription>
              Identificador único para entrar no sistema.
            </FieldDescription>
            <FieldError
              errors={state?.fieldErrors?.username?.map((message) => ({
                message,
              }))}
            />
          </Field>

          <Field data-invalid={Boolean(state?.fieldErrors?.email)}>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="voce@igreja.com"
              className="h-10"
              aria-invalid={Boolean(state?.fieldErrors?.email)}
              required
            />
            <FieldError
              errors={state?.fieldErrors?.email?.map((message) => ({
                message,
              }))}
            />
          </Field>

          <Field data-invalid={Boolean(state?.fieldErrors?.birthday)}>
            <FieldLabel htmlFor="birthday">Data de aniversário</FieldLabel>
            <Input
              id="birthday"
              name="birthday"
              type="date"
              autoComplete="bday"
              className="h-10"
              aria-invalid={Boolean(state?.fieldErrors?.birthday)}
            />
            <FieldDescription>
              Opcional. Usamos para lembrar aniversários da equipe.
            </FieldDescription>
            <FieldError
              errors={state?.fieldErrors?.birthday?.map((message) => ({
                message,
              }))}
            />
          </Field>

          <Field data-invalid={Boolean(state?.fieldErrors?.password)}>
            <FieldLabel htmlFor="password">Senha</FieldLabel>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Crie uma senha"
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
            <FieldDescription>
              Use pelo menos 8 caracteres.
            </FieldDescription>
            <FieldError
              errors={state?.fieldErrors?.password?.map((message) => ({
                message,
              }))}
            />
          </Field>
        </FieldGroup>

        {state?.error ? <FormAlert>{state.error}</FormAlert> : null}

        <SubmitButton
          className="h-10 w-full"
          pendingLabel="Criando conta..."
          size="lg"
        >
          Criar conta
        </SubmitButton>
      </form>

      <FieldDescription className="text-center text-sm">
        Já tem uma conta?{" "}
        <Link
          href={withRedirect("/login", redirectTo)}
          className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
        >
          Entrar
        </Link>
      </FieldDescription>
    </div>
  );
}
