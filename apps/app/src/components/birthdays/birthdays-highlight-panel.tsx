import { CakeIcon } from "lucide-react";

import { relativeBirthdayLabel, type BirthdayEntry } from "@/lib/birthdays";

export function BirthdaysHighlightPanel({
  entry,
  label,
  tone,
}: {
  entry: BirthdayEntry;
  label: string;
  tone: "primary" | "accent";
}) {
  const primary = tone === "primary";

  return (
    <div
      className={
        primary
          ? "flex flex-col justify-between gap-6 rounded-xl bg-primary p-5 text-primary-foreground"
          : "flex flex-col justify-between gap-6 rounded-xl bg-accent/60 p-5 text-accent-foreground"
      }
    >
      <div className="flex items-center justify-between gap-3">
        <span
          className={
            primary
              ? "rounded-full bg-primary-foreground/15 px-2.5 py-1 text-xs font-medium"
              : "rounded-full bg-background/60 px-2.5 py-1 text-xs font-medium"
          }
        >
          {label}
        </span>
        <CakeIcon
          className={
            primary ? "size-5 text-primary-foreground/70" : "size-5 opacity-60"
          }
          aria-hidden="true"
        />
      </div>

      <div className="space-y-1">
        <p className="font-heading text-2xl leading-tight tracking-tight text-balance">
          {entry.name}
        </p>
        <p
          className={
            primary
              ? "text-sm text-primary-foreground/75"
              : "text-sm text-accent-foreground/75"
          }
        >
          {entry.dateLabel} · {relativeBirthdayLabel(entry)}
          {entry.turningAge !== null
            ? ` · completa ${entry.turningAge} anos`
            : ""}
        </p>
      </div>
    </div>
  );
}

export function BirthdaysStat({
  label,
  value,
}: {
  label: string;
  value: number;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
