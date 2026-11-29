"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckIcon } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldLabel,
} from "@/components/ui/field";
import { toastActionError } from "@/components/ui/feedback-toast";
import { Input } from "@/components/ui/input";
import { LoadingButton } from "@/components/ui/loading-state";
import { ExpiredLinkState } from "@/components/ui/resilience-state";
import { ApiV1Error, getApiV1ErrorMessage } from "@/lib/api-v1/client";
import {
  acceptInvitationV1,
  submitOnboardingProfileV1,
} from "@/lib/api-v1/core-endpoints";
import { formatBrazilianPhone } from "@/lib/whatsapp-prompt";

type AcceptInvitationFormProps = {
  invitationId: string;
  needsBirthday?: boolean;
};

/**
 * A.3 — Aceite de convite conectado a `POST /api/v1/invitations/{id}/accept`
 * (sem `email` no body; usa exclusivamente a sessão autenticada verificada).
 */
export function AcceptInvitationForm({
  invitationId,
  needsBirthday = false,
}: AcceptInvitationFormProps) {
  const router = useRouter();
  const [birthday, setBirthday] = useState("");
  const [phone, setPhone] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);

  async function handleAccept(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    try {
      await acceptInvitationV1(invitationId);

      if (needsBirthday && birthday.trim() && phone.trim()) {
        await submitOnboardingProfileV1({
          phone: phone.trim(),
          birthday: birthday.trim(),
        }).catch(() => undefined);
      }

      router.push("/");
      router.refresh();
    } catch (err) {
      if (err instanceof ApiV1Error && err.code === "EXPIRED") {
        setExpired(true);
        setPending(false);
        return;
      }

      const message = getApiV1ErrorMessage(
        err,
        "Não foi possível aceitar o convite agora.",
      );
      setError(message);
      toastActionError({ message });
      setPending(false);
    }
  }

  if (expired) {
    return (
      <ExpiredLinkState
        variant="invitation"
        primaryAction={
          <Button asChild className="min-h-11 w-full">
            <Link href="/login">Ir para o login</Link>
          </Button>
        }
      />
    );
  }

  return (
    <form onSubmit={handleAccept} className="space-y-4">
      {needsBirthday ? (
        <div className="space-y-4 rounded-xl border border-border bg-editorial-paper/50 p-4">
          <Field>
            <FieldLabel htmlFor="invite-phone">
              WhatsApp (opcional)
            </FieldLabel>
            <Input
              id="invite-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              placeholder="(11) 99999-8888"
              value={phone}
              onChange={(event) =>
                setPhone(formatBrazilianPhone(event.target.value))
              }
              className="h-11 bg-card"
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="birthday">
              Data de aniversário (opcional)
            </FieldLabel>
            <Input
              id="birthday"
              name="birthday"
              type="date"
              autoComplete="bday"
              value={birthday}
              onChange={(event) => setBirthday(event.target.value)}
              className="h-11 bg-card"
            />
            <FieldDescription>
              Usamos para lembrar aniversários da equipe.
            </FieldDescription>
          </Field>
        </div>
      ) : null}

      {error ? <FormAlert>{error}</FormAlert> : null}

      <LoadingButton
        type="submit"
        loading={pending}
        loadingLabel="Aceitando convite…"
        className="min-h-11 w-full"
        size="lg"
      >
        <CheckIcon className="size-4" aria-hidden="true" />
        Aceitar convite e entrar
      </LoadingButton>
    </form>
  );
}
