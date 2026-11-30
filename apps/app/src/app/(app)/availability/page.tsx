import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import {
  getMyAvailabilityAction,
  getMyUnavailabilitiesAction,
} from "@/app/actions/availability";
import { DomainSubtabs } from "@/components/app/domain-subtabs-server";
import { AvailabilityEditor } from "@/components/availability/availability-editor";
import { UnavailabilitySection } from "@/components/availability/unavailability-section";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { PageSkeleton } from "@/components/ui/loading-state";
import { requireOrganizationContext } from "@/lib/organizations";
import { can } from "@/lib/permissions/service";

export const metadata: Metadata = {
  title: "Disponibilidade",
};

export default function AvailabilityPage() {
  return (
    <Suspense fallback={<AvailabilitySkeleton />}>
      <AvailabilityContent />
    </Suspense>
  );
}

async function AvailabilityContent() {
  await connection();
  await requireOrganizationContext();

  const hasAccess = await can("schedules", "manageOwnAvailability");
  if (!hasAccess) {
    return (
      <div className="mx-auto w-full max-w-6xl py-8">
        <ErrorState
          variant="forbidden"
          title="Módulo de disponibilidade não disponível"
          description="O módulo de Escalas e disponibilidade não está liberado para você nesta igreja. Fale com a liderança se precisar informar quando pode servir."
          primaryAction={
            <Button asChild variant="outline">
              <Link href="/departments">Voltar para Departamentos</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const [data, unavailabilities] = await Promise.all([
    getMyAvailabilityAction(),
    getMyUnavailabilitiesAction(),
  ]);

  if (!data) return null;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <DomainSubtabs domain="cultos" />
      <header className="space-y-1.5">
        <h1 className="font-heading text-2xl font-bold tracking-tight sm:text-3xl">
          Disponibilidade
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Informe quando você pode servir. A liderança usa esses horários para
          montar as escalas dos encontros.
        </p>
      </header>

      <AvailabilityEditor initialData={data} />
      <UnavailabilitySection initialItems={unavailabilities} />
    </div>
  );
}

function AvailabilitySkeleton() {
  return <PageSkeleton variant="detail" />;
}
