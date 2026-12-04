/**
 * Tipos e rótulos da Visão do Líder.
 *
 * Ficam fora do serviço (`server-only`) porque o painel da Home é um Client
 * Component e precisa do mesmo contrato.
 */

export type LeaderServiceSlot = {
  departmentId: string;
  departmentName: string;
  functionId: string;
  functionName: string;
};

export type LeaderService = {
  eventId: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
  total: number;
  filled: number;
  open: number;
  openSlots: LeaderServiceSlot[];
  /** Quem já está escalado neste evento (qualquer função). */
  assignedPersonIds: string[];
  /** Quem marcou indisponibilidade que cobre o horário do evento. */
  unavailablePersonIds: string[];
};

export type LeaderVolunteer = {
  personId: string;
  name: string;
  avatarUrl: string | null;
  departmentId: string;
  departmentName: string;
  functionIds: string[];
  experienceLevel: string | null;
  /** Escalas no mês corrente — o desempate do cartão de escalação. */
  monthAssignments: number;
};

export type LeaderCoverageData = {
  services: LeaderService[];
  volunteers: LeaderVolunteer[];
};

const EXPERIENCE_LABEL: Record<string, string> = {
  beginner: "Em treinamento",
  intermediate: "Intermediário",
  advanced: "Experiente",
};

export function experienceLabel(level: string | null | undefined) {
  if (!level) return null;
  return EXPERIENCE_LABEL[level] ?? null;
}
