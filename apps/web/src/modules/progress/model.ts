export const progressTimeZone = "America/Mexico_City";
const dayMs = 86400000;
export function localDay(value: Date | string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: progressTimeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}
export const shiftDay = (date: string, days: number) =>
  new Date(Date.parse(date + "T00:00:00Z") + days * dayMs)
    .toISOString()
    .slice(0, 10);
export function progressWindow(now: Date) {
  const today = localDay(now),
    weekday = new Date(today + "T00:00:00Z").getUTCDay();
  const monday = shiftDay(today, -((weekday + 6) % 7));
  return { today, monday, start: shiftDay(monday, -49) };
}
export function weeklyFrequency(
  completed: { completed_at: string }[],
  now: Date,
) {
  const { start } = progressWindow(now);
  const weeks = Array.from({ length: 8 }, (_, i) => ({
    start: shiftDay(start, 7 * i),
    count: 0,
  }));
  for (const row of completed) {
    const instant = new Date(row.completed_at);
    if (!Number.isFinite(instant.getTime()) || instant > now) continue;
    const index = Math.floor(
      (Date.parse(localDay(instant) + "T00:00:00Z") -
        Date.parse(start + "T00:00:00Z")) /
        (7 * dayMs),
    );
    if (index >= 0 && index < 8) weeks[index].count++;
  }
  return weeks;
}
export type MeasurementPoint = {
  id: string;
  kind: "weight" | "height";
  measured_on: string;
  recorded_at: string;
  original_value: number;
};
export type ValueRevision = {
  measurement_id: string;
  version: number;
  new_value: number;
};
export function measurementEvolution(
  rows: MeasurementPoint[],
  revisions: ValueRevision[],
  kind: MeasurementPoint["kind"],
) {
  const latest = new Map<string, ValueRevision>();
  for (const r of revisions)
    if (
      !latest.has(r.measurement_id) ||
      latest.get(r.measurement_id)!.version < r.version
    )
      latest.set(r.measurement_id, r);
  return rows
    .filter((r) => r.kind === kind)
    .sort(
      (a, b) =>
        a.measured_on.localeCompare(b.measured_on) ||
        a.recorded_at.localeCompare(b.recorded_at) ||
        a.id.localeCompare(b.id),
    )
    .map((r) => ({
      id: r.id,
      date: r.measured_on,
      value: latest.get(r.id)?.new_value ?? r.original_value,
    }));
}
export type EvolutionPoint = ReturnType<typeof measurementEvolution>[number];
