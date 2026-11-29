/** Better Auth/Django-style date key in the church's canonical timezone. */
export function dateKeyInSaoPaulo(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

export function daysAgoKey(date: Date, days: number): string {
  return dateKeyInSaoPaulo(new Date(date.getTime() - days * 24 * 60 * 60 * 1000));
}
