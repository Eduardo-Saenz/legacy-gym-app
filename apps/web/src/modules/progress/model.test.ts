import { expect, test } from "vitest";
import { progressWindow, weeklyFrequency, measurementEvolution } from "./model";
test("agrupa de lunes a domingo en Ciudad de México y cubre cambio de año", () => {
  const now = new Date("2027-01-04T05:59:59Z");
  expect(progressWindow(now)).toEqual({
    today: "2027-01-03",
    monday: "2026-12-28",
    start: "2026-11-09",
  });
  const weeks = weeklyFrequency(
    [
      { completed_at: "2026-12-28T05:59:59Z" },
      { completed_at: "2026-12-28T06:00:00Z" },
      { completed_at: "2027-01-04T06:00:00Z" },
      { completed_at: "2026-11-09T05:59:59Z" },
    ],
    now,
  );
  expect(weeks).toHaveLength(8);
  expect(weeks.at(-1)?.count).toBe(1);
  expect(weeks.at(-2)?.count).toBe(1);
  expect(weeks.reduce((n, w) => n + w.count, 0)).toBe(2);
});
test("conserva semanas sin sesiones y reconoce el lunes a medianoche", () => {
  const now = new Date("2027-01-04T06:00:00Z");
  const weeks = weeklyFrequency([{ completed_at: now.toISOString() }], now);
  expect(weeks.at(-1)).toEqual({ start: "2027-01-04", count: 1 });
  expect(weeks.slice(0, -1).every((w) => w.count === 0)).toBe(true);
});
test("aplica la revisión más alta y ordena por medición, captura e identificador", () => {
  const rows = [
    {
      id: "b",
      kind: "weight" as const,
      measured_on: "2026-01-02",
      recorded_at: "2026-01-03T00:00:00Z",
      original_value: 70,
    },
    {
      id: "a",
      kind: "weight" as const,
      measured_on: "2026-01-01",
      recorded_at: "2026-01-04T00:00:00Z",
      original_value: 75,
    },
    {
      id: "c",
      kind: "height" as const,
      measured_on: "2026-01-01",
      recorded_at: "2026-01-03T00:00:00Z",
      original_value: 175,
    },
  ];
  const revisions = [
    { measurement_id: "b", version: 2, new_value: 72 },
    { measurement_id: "b", version: 1, new_value: 71 },
  ];
  expect(measurementEvolution(rows, revisions, "weight")).toEqual([
    { id: "a", date: "2026-01-01", value: 75 },
    { id: "b", date: "2026-01-02", value: 72 },
  ]);
  expect(measurementEvolution(rows, revisions, "height")[0].value).toBe(175);
  expect(rows[0].original_value).toBe(70);
});
