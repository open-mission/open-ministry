import Link from "next/link";
import { CakeIcon } from "lucide-react";

import { OwnBirthdayCard } from "@/components/birthdays/own-birthday-card";
import {
  BirthdaysHighlightPanel,
  BirthdaysStat,
} from "@/components/birthdays/birthdays-highlight-panel";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StandardEmptyState } from "@/components/ui/empty-state";
import {
  buildBirthdayEntries,
  getTodayInSaoPaulo,
  groupBirthdaysByMonth,
  type BirthdayEntry,
  type CalendarDate,
} from "@/lib/birthdays";

type BirthdayPerson = Parameters<typeof buildBirthdayEntries>[0][number];
type MonthGroup = ReturnType<typeof groupBirthdaysByMonth>[number];

export type BirthdaysTabPanelProps = {
  people: BirthdayPerson[];
  /** When omitted, falls back to `isAdmin`. */
  includeAge?: boolean;
  isAdmin?: boolean;
  ownBirthday?: string | null;
  maxDate?: string;
  today?: CalendarDate;
};

function toDateInputValue(today: CalendarDate) {
  return `${today.year}-${String(today.month).padStart(2, "0")}-${String(
    today.day,
  ).padStart(2, "0")}`;
}

export function BirthdaysTabPanel({
  people,
  includeAge,
  isAdmin = false,
  ownBirthday = null,
  maxDate,
  today: todayProp,
}: BirthdaysTabPanelProps) {
  const today = todayProp ?? getTodayInSaoPaulo();
  const withAge = includeAge ?? isAdmin;
  const entries = buildBirthdayEntries(people, { includeAge: withAge, today });
  const groups = groupBirthdaysByMonth(entries, today);

  const highlights: { entry: BirthdayEntry; label: string }[] = [
    ...entries
      .filter((entry) => entry.isToday)
      .map((entry) => ({ entry, label: "Hoje" })),
    ...entries
      .filter((entry) => entry.isTomorrow)
      .map((entry) => ({ entry, label: "Amanhã" })),
  ];

  if (highlights.length < 2) {
    for (const entry of entries) {
      if (
        highlights.some(
          (highlight) => highlight.entry.personId === entry.personId,
        )
      ) {
        continue;
      }
      highlights.push({ entry, label: "Próximo" });
      if (highlights.length >= 2) break;
    }
  }

  const currentYearGroups = groups.filter((group) => group.month >= today.month);
  const nextYearGroups = groups.filter((group) => group.month < today.month);
  const thisMonthCount = entries.filter(
    (entry) => entry.month === today.month,
  ).length;
  const withoutBirthday = people.length - entries.length;

  const renderMonthSection = (group: MonthGroup) => (
    <section key={group.month} className="space-y-2">
      <div className="flex items-baseline justify-between gap-2 border-b pb-1.5">
        <h3 className="font-heading text-lg tracking-tight">{group.label}</h3>
        <span className="text-[0.7rem] whitespace-nowrap text-muted-foreground">
          {group.entries.length === 0
            ? "sem datas"
            : group.entries.length === 1
              ? "1 aniversário"
              : `${group.entries.length} aniversários`}
        </span>
      </div>
      {group.entries.length === 0 ? null : (
        <ul className="space-y-1">
          {group.entries.map((entry) => (
            <li
              key={entry.personId}
              className="flex items-baseline justify-between gap-3"
            >
              <span className="flex min-w-0 items-baseline gap-2">
                <span className="w-6 shrink-0 text-right font-heading text-base text-primary">
                  {entry.day}
                </span>
                <span className="truncate text-sm">{entry.name}</span>
              </span>
              {entry.turningAge !== null ? (
                <span className="shrink-0 text-[0.7rem] whitespace-nowrap text-muted-foreground">
                  {entry.birthYear} · {entry.turningAge} anos
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  const renderYearCard = (
    title: string,
    year: number,
    yearGroups: MonthGroup[],
    description: string,
    outlined = false,
  ) =>
    yearGroups.length === 0 ? null : (
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="font-heading text-xl tracking-tight">
              {title}
            </CardTitle>
            <Badge
              variant={outlined ? "outline" : "secondary"}
              className={
                outlined
                  ? "border-primary/30 bg-primary/5 text-xs font-semibold text-primary"
                  : "text-xs font-semibold"
              }
            >
              {year}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">{description}</p>
        </CardHeader>
        <CardContent>
          <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
            {yearGroups.map(renderMonthSection)}
          </div>
        </CardContent>
      </Card>
    );

  return (
    <div className="grid gap-6 lg:grid-cols-[1.55fr_0.85fr]">
      <div className="space-y-6">
        {entries.length === 0 ? (
          <StandardEmptyState
            icon={<CakeIcon className="size-6" aria-hidden="true" />}
            title="Nenhuma data cadastrada ainda"
            description="Cada pessoa pode preencher a própria data de nascimento ao lado. Assim que a primeira data chegar, os aniversários aparecem aqui."
            primaryAction={
              <Link
                href="/members"
                className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border bg-background px-4 text-sm font-medium hover:bg-muted"
              >
                Ver lista de pessoas
              </Link>
            }
          />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              {highlights.map(({ entry, label }, index) => (
                <BirthdaysHighlightPanel
                  key={`${entry.personId}-${label}`}
                  entry={entry}
                  label={label}
                  tone={index === 0 ? "primary" : "accent"}
                />
              ))}
            </div>
            {renderYearCard(
              `Ainda em ${today.year}`,
              today.year,
              currentYearGroups,
              "Aniversários restantes deste ano.",
            )}
            {renderYearCard(
              `Próximo ano (${today.year + 1})`,
              today.year + 1,
              nextYearGroups,
              "Aniversários para o início do próximo ano.",
              true,
            )}
          </>
        )}
      </div>

      <div className="space-y-4">
        <OwnBirthdayCard
          birthday={ownBirthday}
          maxDate={maxDate ?? toDateInputValue(today)}
        />
        {entries.length > 0 ? (
          <Card>
            <CardContent className="space-y-3 p-5">
              <dl className="space-y-2 text-sm">
                <BirthdaysStat label="Pessoas com data" value={entries.length} />
                <BirthdaysStat label="Neste mês" value={thisMonthCount} />
                {withAge && withoutBirthday > 0 ? (
                  <BirthdaysStat label="Sem data" value={withoutBirthday} />
                ) : null}
              </dl>
              <p className="border-t pt-3 text-xs leading-relaxed text-muted-foreground">
                {withAge
                  ? "Administradores veem o ano de nascimento e a idade. Os demais membros veem apenas o dia e o mês."
                  : "O ano de nascimento e a idade ficam visíveis apenas para administradores."}
              </p>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

