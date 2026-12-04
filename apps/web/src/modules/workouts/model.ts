import type { Session } from "@/modules/planning/model";
export type PerformedSet = {
  reps: number | null;
  seconds: number | null;
  load: number | null;
  distance: number | null;
};
export type PerformedExercise = {
  block: number;
  item: number;
  skipped: boolean;
  sets: PerformedSet[];
};
export type WorkoutResult = { notes: string; exercises: PerformedExercise[] };
export const emptySet = (): PerformedSet => ({
  reps: null,
  seconds: null,
  load: null,
  distance: null,
});
function keys(
  value: unknown,
  expected: string[],
): value is Record<string, unknown> {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === expected.length &&
    expected.every((k) => Object.hasOwn(value, k))
  );
}
function number(value: unknown, max: number, integer = false, min = 1) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max &&
    (!integer || Number.isInteger(value))
  );
}
export function validateResult(
  value: unknown,
  prescription: Session,
  finish: boolean,
): string | null {
  if (
    !keys(value, ["notes", "exercises"]) ||
    typeof value.notes !== "string" ||
    [...value.notes].length > 2000 ||
    !Array.isArray(value.exercises) ||
    new TextEncoder().encode(JSON.stringify(value)).length > 750000
  )
    return "Registro de entrenamiento no válido.";
  let index = 0;
  for (const [bi, block] of prescription.blocks.entries())
    for (const [ii, item] of block.items.entries()) {
      const exercise = value.exercises[index++];
      if (
        !keys(exercise, ["block", "item", "skipped", "sets"]) ||
        exercise.block !== bi + 1 ||
        exercise.item !== ii + 1 ||
        typeof exercise.skipped !== "boolean" ||
        !Array.isArray(exercise.sets)
      )
        return "Los ejercicios deben coincidir con la rutina.";
      if (
        exercise.sets.length > 60 ||
        (exercise.skipped && exercise.sets.length !== 0) ||
        (finish && !exercise.skipped && !exercise.sets.length)
      )
        return "Registra series o marca el ejercicio como omitido.";
      for (const set of exercise.sets) {
        if (!keys(set, ["reps", "seconds", "load", "distance"]))
          return "Serie no válida.";
        if (
          (finish && set[item.mode] === null) ||
          (set.reps !== null &&
            (item.mode !== "reps" || !number(set.reps, 500, true))) ||
          (set.seconds !== null &&
            (item.mode !== "seconds" || !number(set.seconds, 14400, true))) ||
          (set.load !== null &&
            (!item.exercise?.metrics.includes("load") ||
              !number(set.load, 1000, false, 0))) ||
          (set.distance !== null &&
            (!item.exercise?.metrics.includes("distance") ||
              !number(set.distance, 1000000)))
        )
          return "Revisa las métricas realizadas de cada serie.";
      }
    }
  return index === value.exercises.length
    ? null
    : "Los ejercicios deben coincidir con la rutina.";
}
