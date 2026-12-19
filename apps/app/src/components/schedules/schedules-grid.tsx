import Link from "next/link";

import {
  eventDateParts,
  formatEventTimeRange,
} from "@/lib/events-pure";
import type { ScheduleSummary } from "@/components/schedules/schedule-summary";

type GridEvent = Pick<
  ScheduleSummary,
  "id" | "title" | "startsAt" | "endsAt" | "functions" | "schedule" | "departments"
>;

type GridRow = {
  key: string;
  departmentName: string;
  functionName: string;
};

function personLabel(person: {
  name?: string | null;
  user?: { name?: string | null } | null;
}) {
  return person.name?.trim() || person.user?.name?.trim() || "Escalado";
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * Mesa de Escalas (`2.2`): grade função × próximos encontros.
 * Mostra quem está escalado em cada função e onde ainda há vaga, sem
 * depender de endpoint novo — usa os eventos e atribuições já carregados.
 */
export function SchedulesGrid({ events }: { events: GridEvent[] }) {
  const columns = events.slice(0, 4);

  if (columns.length === 0) {
    return null;
  }

  const rows = new Map<string, GridRow>();

  for (const event of columns) {
    const departmentNameById = new Map(
      event.departments.map((item) => [
        item.departmentId,
        item.department.name,
      ]),
    );
    const functionNameById = new Map(
      event.departments.flatMap((item) =>
        item.department.functions.map((fn) => [fn.id, fn.name] as const),
      ),
    );

    for (const fn of event.functions) {
      const key = `${fn.departmentId}:${fn.functionId}`;
      if (rows.has(key)) {
        continue;
      }
      rows.set(key, {
        key,
        departmentName: departmentNameById.get(fn.departmentId) ?? "Equipe",
        functionName: functionNameById.get(fn.functionId) ?? "Função",
      });
    }
  }

  const rowList = [...rows.values()].sort((a, b) =>
    `${a.departmentName} ${a.functionName}`.localeCompare(
      `${b.departmentName} ${b.functionName}`,
      "pt-BR",
    ),
  );

  if (rowList.length === 0) {
    return null;
  }

  const assignmentsByCell = new Map<string, { id: string; label: string }[]>();
  for (const event of columns) {
    for (const assignment of event.schedule?.assignments ?? []) {
      const key = `${event.id}:${assignment.departmentId}:${assignment.functionId}`;
      const list = assignmentsByCell.get(key) ?? [];
      list.push({
        id: assignment.id,
        label: personLabel(assignment.person),
      });
      assignmentsByCell.set(key, list);
    }
  }

  let openSlots = 0;
  for (const event of columns) {
    for (const row of rowList) {
      const [departmentId] = row.key.split(":");
      const key = `${event.id}:${departmentId}:${row.key.split(":")[1]}`;
      if (!(assignmentsByCell.get(key) ?? []).length) {
        const belongs = event.functions.some(
          (fn) =>
            fn.departmentId === departmentId &&
            `${fn.departmentId}:${fn.functionId}` === row.key,
        );
        if (belongs) {
          openSlots += 1;
        }
      }
    }
  }

  return (
    <section
      aria-labelledby="schedules-grid-title"
      className="flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2
            id="schedules-grid-title"
            className="font-santuario-display text-lg font-semibold tracking-tight text-santuario-tinta"
          >
            Mesa de escalas
          </h2>
          <p className="text-xs text-santuario-tinta-suave">
            {openSlots === 0
              ? "Todas as funções destes encontros estão preenchidas"
              : `${openSlots} ${openSlots === 1 ? "vaga aberta" : "vagas abertas"} nestes encontros`}
          </p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-santuario-linha bg-santuario-cartao">
        <table className="w-full min-w-[760px] border-collapse text-left">
          <thead>
            <tr className="border-b border-santuario-linha bg-santuario-alabastro/60">
              <th
                scope="col"
                className="px-4 py-3 text-[11px] font-semibold tracking-[0.14em] text-santuario-tinta-suave uppercase"
              >
                Função
              </th>
              {columns.map((event) => {
                const parts = eventDateParts(event.startsAt);
                return (
                  <th key={event.id} scope="col" className="px-3 py-3">
                    <Link
                      href={`/events/${event.id}`}
                      className="block truncate text-xs font-semibold text-santuario-tinta hover:underline"
                    >
                      {parts.weekday} {parts.day} ·{" "}
                      {formatEventTimeRange(event.startsAt, event.endsAt)}
                    </Link>
                    <span className="block truncate text-[11px] font-normal text-santuario-tinta-suave">
                      {event.title}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rowList.map((row) => {
              const [departmentId, functionId] = row.key.split(":");
              return (
                <tr
                  key={row.key}
                  className="border-b border-santuario-linha/70 last:border-0"
                >
                  <th scope="row" className="px-4 py-2.5 align-middle">
                    <span className="block text-sm font-medium text-santuario-tinta">
                      {row.functionName}
                    </span>
                    <span className="block text-[11px] text-santuario-tinta-suave">
                      {row.departmentName}
                    </span>
                  </th>
                  {columns.map((event) => {
                    const isFunctionOfEvent = event.functions.some(
                      (fn) =>
                        fn.departmentId === departmentId &&
                        fn.functionId === functionId,
                    );

                    if (!isFunctionOfEvent) {
                      return (
                        <td
                          key={event.id}
                          className="px-3 py-2.5 text-[11px] text-santuario-tinta-suave/60"
                        >
                          —
                        </td>
                      );
                    }

                    const assigned =
                      assignmentsByCell.get(
                        `${event.id}:${departmentId}:${functionId}`,
                      ) ?? [];

                    return (
                      <td key={event.id} className="px-3 py-2.5 align-top">
                        {assigned.length === 0 ? (
                          <Link
                            href={`/events/${event.id}`}
                            className="inline-flex items-center rounded-full bg-santuario-ambar-fundo px-2 py-0.5 text-[11px] font-semibold text-santuario-ambar hover:bg-santuario-ouro-suave"
                          >
                            Vaga
                          </Link>
                        ) : (
                          <ul className="flex flex-col gap-1">
                            {assigned.map((person) => (
                              <li
                                key={person.id}
                                className="flex items-center gap-1.5"
                              >
                                <span
                                  className="flex size-6 shrink-0 items-center justify-center rounded-full bg-santuario-pinho text-[10px] font-semibold text-santuario-pergaminho"
                                  aria-hidden="true"
                                >
                                  {initials(person.label)}
                                </span>
                                <span className="truncate text-xs text-santuario-tinta">
                                  {person.label}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
