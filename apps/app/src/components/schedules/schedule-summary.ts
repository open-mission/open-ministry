import type { EventListItem } from "@/lib/events";

export type ScheduleSummaryPerson = {
  name: string;
  image: string | null;
  user?: {
    name: string;
    image: string | null;
  } | null;
};

export type ScheduleSummaryAssignment = {
  id: string;
  personId: string;
  departmentId: string;
  functionId: string;
  person: ScheduleSummaryPerson;
};

export type ScheduleSummary = {
  id: string;
  title: string;
  location: string | null;
  startsAt: Date;
  endsAt: Date;
  departments: {
    departmentId: string;
    department: {
      name: string;
      functions: { id: string; name: string }[];
    };
  }[];
  functions: { departmentId: string; functionId: string }[];
  schedule: {
    assignments: ScheduleSummaryAssignment[];
  } | null;
};

/**
 * Projeta os eventos carregados no servidor para o subconjunto exibido e
 * filtrado pelas Escalas. Evita enviar ao cliente campos completos de
 * pessoa/usuário, funções e cronograma que a tela não usa.
 */
export function projectScheduleSummary(event: EventListItem): ScheduleSummary {
  return {
    id: event.id,
    title: event.title,
    location: event.location,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    departments: event.departments.map((item) => ({
      departmentId: item.departmentId,
      department: {
        name: item.department.name,
        functions: item.department.functions.map((fn) => ({
          id: fn.id,
          name: fn.name,
        })),
      },
    })),
    functions: event.functions.map((fn) => ({
      departmentId: fn.departmentId,
      functionId: fn.functionId,
    })),
    schedule: event.schedule
      ? {
          assignments: event.schedule.assignments.map((assignment) => ({
            id: assignment.id,
            personId: assignment.personId,
            departmentId: assignment.departmentId,
            functionId: assignment.functionId,
            person: {
              name: assignment.person.name,
              image: assignment.person.image,
              user: assignment.person.user
                ? {
                    name: assignment.person.user.name,
                    image: assignment.person.user.image,
                  }
                : null,
            },
          })),
        }
      : null,
  };
}

export function projectScheduleSummaries(
  events: EventListItem[],
): ScheduleSummary[] {
  return events.map(projectScheduleSummary);
}
