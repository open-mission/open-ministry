import type { ActorContext } from "../../shared/actor";
import type { CalendarBundle } from "./schemas";

export interface CalendarRepositoryPort {
  /** Agenda agregada da igreja para o ator (eventos, escalas, indisponibilidades, aniversários). */
  getBundle(actor: ActorContext): Promise<CalendarBundle>;
}