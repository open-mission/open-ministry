"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRightIcon,
  ChevronDownIcon,
  CheckIcon,
  Loader2Icon,
  UserCheckIcon,
  UsersIcon,
} from "lucide-react";
import { toast } from "sonner";

import { saveScheduleAssignmentAction } from "@/app/actions/events";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  experienceLabel,
  type LeaderService,
  type LeaderServiceSlot,
  type LeaderVolunteer,
} from "@/features/home/lib/leader-coverage-types";
import { cn } from "@/lib/utils";
import { formatEventTimeRange, relativeDayLabel } from "@/lib/events-pure";
import { getInitials } from "@/lib/format";

export type LeaderMode = "mine" | "lead";

export type MyServiceItem = {
  eventId: string;
  title: string;
  startsAt: Date | string;
  departmentName: string;
  functionName: string;
  placeLabel: string;
};

function serviceChipLabel(service: LeaderService) {
  const relative = relativeDayLabel(service.startsAt);
  const date = new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    day: "2-digit",
    timeZone: "America/Sao_Paulo",
  })
    .format(service.startsAt)
    .replace(/\.$/, "");
  return `${relative ?? date} · ${formatEventTimeRange(service.startsAt, service.endsAt).split(" – ")[0]}`;
}

function coverageLabel(service: LeaderService) {
  if (service.total === 0) return "sem funções";
  if (service.open === 0) return `${service.filled}/${service.total} ok`;
  return `${service.filled}/${service.total} · ${service.open} ${service.open === 1 ? "vaga" : "vagas"}`;
}

function volunteerMeta(volunteer: LeaderVolunteer) {
  const level = experienceLabel(volunteer.experienceLevel);
  const load = `${volunteer.monthAssignments} ${
    volunteer.monthAssignments === 1 ? "escala" : "escalas"
  } no mês`;
  return level ? `${level} · ${load}` : load;
}

/**
 * Visão do Líder da Home (quadro `1.2`).
 *
 * A chave "Meu serviço / Liderar" só aparece para quem gerencia escalas ou
 * disponibilidade. Em "Liderar", o seletor de culto troca o cartão de cobertura
 * e cada função em aberto abre a gaveta de escalação.
 */
export function LeaderScalesPanel({
  services,
  volunteers,
  myServices,
  canLead,
  className,
}: {
  services: LeaderService[];
  volunteers: LeaderVolunteer[];
  myServices: MyServiceItem[];
  canLead: boolean;
  className?: string;
}) {
  const router = useRouter();
  // Líder sem escala própria abre direto no modo de liderança; quem tem
  // função marcada vê primeiro a própria escala.
  const [mode, setMode] = useState<LeaderMode>(
    canLead && myServices.length === 0 ? "lead" : "mine",
  );
  const [selectedEventId, setSelectedEventId] = useState<string | null>(
    services[0]?.eventId ?? null,
  );
  const [local, setLocal] = useState<LeaderService[]>(services);
  const [slot, setSlot] = useState<LeaderServiceSlot | null>(null);
  const [showOthers, setShowOthers] = useState(false);
  const [savingPersonId, setSavingPersonId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const activeService =
    local.find((service) => service.eventId === selectedEventId) ??
    local[0] ??
    null;

  const assignedIds = new Set(activeService?.assignedPersonIds ?? []);
  const unavailableIds = new Set(activeService?.unavailablePersonIds ?? []);

  const candidates = (() => {
    if (!slot) return { available: [], others: [] };

    const pool = volunteers.filter(
      (volunteer) =>
        volunteer.departmentId === slot.departmentId &&
        (volunteer.functionIds.length === 0 ||
          volunteer.functionIds.includes(slot.functionId)),
    );

    const available: LeaderVolunteer[] = [];
    const others: { volunteer: LeaderVolunteer; reason: string }[] = [];

    for (const volunteer of pool) {
      if (assignedIds.has(volunteer.personId)) {
        others.push({ volunteer, reason: "já escalado" });
        continue;
      }
      if (unavailableIds.has(volunteer.personId)) {
        others.push({ volunteer, reason: "indisponível" });
        continue;
      }
      available.push(volunteer);
    }

    available.sort(
      (a, b) => a.monthAssignments - b.monthAssignments || a.name.localeCompare(b.name, "pt-BR"),
    );

    return { available, others };
  })();

  const handleAssign = async (volunteer: LeaderVolunteer) => {
    if (!slot || !activeService || savingPersonId) return;

    const formData = new FormData();
    formData.set("eventId", activeService.eventId);
    formData.set("departmentId", slot.departmentId);
    formData.set("functionId", slot.functionId);
    formData.set("personId", volunteer.personId);

    setSavingPersonId(volunteer.personId);

    try {
      const result = await saveScheduleAssignmentAction(undefined, formData);

      if (result?.error) {
        toast.error(result.error);
        return;
      }

      setLocal((current) =>
        current.map((service) =>
          service.eventId !== activeService.eventId
            ? service
            : {
                ...service,
                filled: Math.min(service.filled + 1, service.total),
                open: Math.max(service.open - 1, 0),
                openSlots: service.openSlots.filter(
                  (item) => item.functionId !== slot.functionId,
                ),
                assignedPersonIds: [
                  ...service.assignedPersonIds,
                  volunteer.personId,
                ],
              },
        ),
      );
      toast.success(`${volunteer.name} escalado em ${slot.functionName}.`);
      setSlot(null);
      setShowOthers(false);
      startTransition(() => router.refresh());
    } catch {
      toast.error("Não foi possível escalar agora. Tente novamente.");
    } finally {
      setSavingPersonId(null);
    }
  };

  return (
    <section
      data-slot="leader-scales-panel"
      aria-labelledby="leader-scales-title"
      className={cn(
        "flex flex-col gap-4 rounded-2xl border border-santuario-linha bg-santuario-cartao p-5",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="leader-scales-title"
          className="font-santuario-display text-lg leading-tight font-semibold tracking-tight text-santuario-tinta"
        >
          Escalas
        </h2>

        {canLead ? (
          <div
            role="group"
            aria-label="Visão de escalas"
            className="flex rounded-full bg-santuario-alabastro p-1"
          >
            {(
              [
                { value: "mine", label: "Meu serviço" },
                { value: "lead", label: "Liderar" },
              ] as const
            ).map((option) => {
              const selected = mode === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setMode(option.value)}
                  className={cn(
                    "inline-flex min-h-11 items-center rounded-full px-3 text-[11px] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-santuario-pinho/50 focus-visible:outline-none",
                    selected
                      ? "bg-santuario-cartao text-santuario-pinho shadow-xs"
                      : "text-santuario-tinta-suave hover:text-santuario-tinta",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {mode === "mine" || !canLead ? (
        myServices.length === 0 ? (
          <p className="text-xs leading-relaxed text-santuario-tinta-suave">
            Você não está escalado nos próximos encontros. Quando a liderança
            escalar você, a função aparece aqui.
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-santuario-linha">
            {myServices.map((item) => (
              <li key={`${item.eventId}:${item.functionName}`}>
                <Link
                  href={`/events/${item.eventId}`}
                  className="flex min-h-11 items-center gap-3 py-2.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-santuario-tinta">
                      {item.title}
                    </span>
                    <span className="block truncate text-[11px] text-santuario-tinta-suave">
                      {item.departmentName} · {item.functionName}
                      {item.placeLabel ? ` · ${item.placeLabel}` : ""}
                    </span>
                  </span>
                  <ArrowRightIcon
                    className="size-4 shrink-0 text-santuario-tinta-suave"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : services.length === 0 ? (
        <p className="text-xs leading-relaxed text-santuario-tinta-suave">
          Nenhum encontro dos seus departamentos está agendado. Crie um culto
          na agenda para começar a escalar.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          <div
            role="group"
            aria-label="Escolher culto"
            className="flex gap-2 overflow-x-auto pb-1"
          >
            {local.map((service) => {
              const selected = service.eventId === activeService?.eventId;
              const complete = service.open === 0 && service.total > 0;
              return (
                <button
                  key={service.eventId}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setSelectedEventId(service.eventId)}
                  className={cn(
                    "flex min-h-11 shrink-0 flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:ring-santuario-pinho/50 focus-visible:outline-none",
                    selected
                      ? "border-santuario-pinho bg-santuario-pinho text-santuario-sobre-hero"
                      : "border-santuario-linha bg-santuario-alabastro text-santuario-tinta hover:border-santuario-pinho/40",
                  )}
                >
                  <span className="text-[11px] font-semibold">
                    {serviceChipLabel(service)}
                  </span>
                  <span
                    className={cn(
                      "text-[11px] font-semibold",
                      selected
                        ? complete
                          ? "text-santuario-sobre-hero/80"
                          : "text-santuario-ouro-suave"
                        : complete
                          ? "text-santuario-tinta-suave"
                          : "text-santuario-ambar",
                    )}
                  >
                    {coverageLabel(service)}
                  </span>
                </button>
              );
            })}
          </div>

          {activeService ? (
            <div className="rounded-2xl border border-santuario-linha bg-santuario-alabastro/60 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-santuario-display text-[17px] leading-tight font-semibold text-santuario-tinta">
                    {activeService.title}
                  </p>
                  <p className="mt-0.5 text-[12px] text-santuario-tinta-suave">
                    {activeService.filled} de {activeService.total} funções
                    preenchidas
                  </p>
                </div>
                {activeService.open > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-santuario-ambar-fundo px-2.5 py-1 text-[11px] font-semibold text-santuario-ambar">
                    {activeService.open}{" "}
                    {activeService.open === 1 ? "vaga" : "vagas"}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-santuario-pinho-suave px-2.5 py-1 text-[11px] font-semibold text-santuario-pinho">
                    <CheckIcon className="size-3" aria-hidden="true" />
                    Equipe completa
                  </span>
                )}
              </div>

              {activeService.total > 0 ? (
                <div
                  className="mt-3 flex gap-1"
                  aria-hidden="true"
                  data-slot="coverage-bar"
                >
                  {Array.from({ length: activeService.total }).map((_, index) => (
                    <span
                      key={index}
                      className={cn(
                        "h-1.5 flex-1 rounded-full",
                        index < activeService.filled
                          ? "bg-santuario-pinho"
                          : "bg-santuario-ouro-sagrado/60",
                      )}
                    />
                  ))}
                </div>
              ) : null}

              {activeService.openSlots.length > 0 ? (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-medium text-santuario-tinta-suave">
                    Faltam:
                  </span>
                  {activeService.openSlots.map((item) => (
                    <button
                      key={`${item.departmentId}:${item.functionId}`}
                      type="button"
                      onClick={() => {
                        setSlot(item);
                        setShowOthers(false);
                      }}
                      className="inline-flex min-h-11 items-center rounded-full bg-santuario-ambar-fundo px-2.5 text-[11px] font-semibold text-santuario-ambar transition-colors hover:bg-santuario-ouro-suave focus-visible:ring-2 focus-visible:ring-santuario-ambar/40 focus-visible:outline-none"
                    >
                      {item.functionName}
                      <span className="sr-only">
                        {" "}
                        — abrir a escalação de {item.departmentName}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-3 flex items-center gap-1.5 text-[11px] font-medium text-santuario-tinta-suave">
                  <UserCheckIcon className="size-3.5" aria-hidden="true" />
                  Todas as funções deste culto têm alguém escalado.
                </p>
              )}
            </div>
          ) : null}

          <Link
            href="/schedules"
            className="inline-flex min-h-11 items-center gap-1 self-start text-[11px] font-semibold text-santuario-pinho hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            Gerenciar escalas
            <ArrowRightIcon className="size-3" aria-hidden="true" />
          </Link>
        </div>
      )}

      <Sheet open={slot !== null} onOpenChange={(open) => !open && setSlot(null)}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Escalar {slot?.functionName}</SheetTitle>
            <SheetDescription>
              {candidates.available.length} disponíveis · menor carga no mês
              primeiro
            </SheetDescription>
          </SheetHeader>

          <div className="flex flex-col gap-2 px-4 pb-4">
            {candidates.available.length === 0 ? (
              <p className="rounded-xl border border-dashed border-santuario-linha px-3 py-4 text-center text-[12px] leading-relaxed text-santuario-tinta-suave">
                Ninguém disponível para esta função. Veja abaixo quem está
                indisponível ou já escalado.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {candidates.available.map((volunteer) => (
                  <li
                    key={volunteer.personId}
                    className="flex items-center gap-3 rounded-[14px] border border-santuario-linha bg-santuario-pergaminho p-2.5"
                  >
                    <span className="relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-santuario-pinho text-[11px] font-semibold text-santuario-sobre-hero">
                      {volunteer.avatarUrl ? (
                        <Image
                          src={volunteer.avatarUrl}
                          alt=""
                          width={36}
                          height={36}
                          className="size-9 object-cover"
                        />
                      ) : (
                        getInitials(volunteer.name)
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold text-santuario-tinta">
                        {volunteer.name}
                      </span>
                      <span className="block truncate text-[11px] text-santuario-tinta-suave">
                        {volunteerMeta(volunteer)}
                      </span>
                    </span>
                    <Button
                      type="button"
                      onClick={() => handleAssign(volunteer)}
                      disabled={savingPersonId !== null}
                      className="min-h-11 shrink-0"
                    >
                      {savingPersonId === volunteer.personId ? (
                        <Loader2Icon
                          className="size-4 animate-spin"
                          aria-hidden="true"
                        />
                      ) : null}
                      Escalar
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            {candidates.others.length > 0 ? (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setShowOthers((current) => !current)}
                  aria-expanded={showOthers}
                  className="inline-flex min-h-11 items-center justify-between gap-2 rounded-[12px] bg-santuario-alabastro px-3 text-[12px] font-medium text-santuario-tinta-suave focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  Ver indisponíveis ou já escalados ({candidates.others.length})
                  <ChevronDownIcon
                    className={cn(
                      "size-4 transition-transform",
                      showOthers && "rotate-180",
                    )}
                    aria-hidden="true"
                  />
                </button>

                {showOthers ? (
                  <ul className="flex flex-col gap-1.5 px-1">
                    {candidates.others.map(({ volunteer, reason }) => (
                      <li
                        key={volunteer.personId}
                        className="flex items-center gap-2 text-[11px] text-santuario-tinta-suave"
                      >
                        <UsersIcon className="size-3.5" aria-hidden="true" />
                        <span className="truncate">{volunteer.name}</span>
                        <span className="ml-auto shrink-0">{reason}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
    </section>
  );
}
