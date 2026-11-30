import type { AvailabilityPeriod } from "@/db/schema";

export type TeamAvailabilityEntry = {
  personId: string;
  personName: string;
  date: string;
  isBlocked: boolean;
  reason: string | null;
  allDay: boolean;
  periods: AvailabilityPeriod[];
};

/**
 * Converte a resposta de `GET /availability/team` no mapa que a tela do
 * evento usa: só bloqueia a pessoa quando o bloqueio cobre o período do
 * encontro (`allDay` ou o período dentro de `periods`). Um bloqueio só à
 * noite não pode marcar presença de dia inteiro como indisponível.
 */
export function buildEventUnavailability(
  entries: TeamAvailabilityEntry[],
  { date, period }: { date: string; period: AvailabilityPeriod },
): Record<string, { isBlocked: boolean; reason?: string | null }> {
  const result: Record<string, { isBlocked: boolean; reason?: string | null }> =
    {};

  for (const entry of entries) {
    if (entry.date !== date) continue;
    if (!entry.allDay && !entry.periods.includes(period)) continue;
    result[entry.personId] = {
      isBlocked: true,
      reason: entry.reason ?? "Indisponível nesta data",
    };
  }

  return result;
}
