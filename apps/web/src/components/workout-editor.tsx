"use client";
import { useActionState, useState, useEffect } from "react";
import { persistWorkout } from "@/modules/workouts/actions";
import {
  emptySet,
  type WorkoutResult,
  type PerformedSet,
  validateResult,
} from "@/modules/workouts/model";
import type { Workout } from "@/modules/workouts/records";
export function WorkoutEditor({
  workout,
  initial,
  correction = false,
}: {
  workout: Workout;
  initial: WorkoutResult;
  correction?: boolean;
}) {
  const [result, setResult] = useState(initial),
    [dirty, setDirty] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [state, submit, pending] = useActionState(
    async (
      previous: Awaited<ReturnType<typeof persistWorkout>>,
      form: FormData,
    ) => {
      const state = await persistWorkout(previous, form);
      if (!state.error) setDirty(false);
      return state;
    },
    {},
  );
  useEffect(() => {
    if (!dirty || pending) return;
    const prevent = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, [dirty, pending]);
  const update = (next: WorkoutResult) => {
    setDirty(true);
    setLocalError(null);
    setResult(next);
  };
  const updateExercise = (
    index: number,
    sets: PerformedSet[],
    skipped = false,
  ) =>
    update({
      ...result,
      exercises: result.exercises.map((e, i) =>
        i === index ? { ...e, sets, skipped } : e,
      ),
    });
  return (
    <form
      className="grid gap-4"
      action={submit}
      aria-busy={pending}
      inert={pending}
      onSubmit={(e) => {
        const intent = (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
          "value",
        );
        const error = validateResult(
          result,
          workout.prescription,
          correction || intent === "finish",
        );
        if (error) {
          e.preventDefault();
          setLocalError(error);
        }
      }}
    >
      <input type="hidden" name="id" value={workout.id} />
      <input type="hidden" name="revision" value={workout.revision} />
      <input type="hidden" name="document" value={JSON.stringify(result)} />
      <p>
        Los campos de abajo son lo realizado. La prescripción original se
        conserva para comparar. Guarda el avance antes de salir.
      </p>
      {result.exercises.map((exercise, index) => {
        const block = workout.prescription.blocks[exercise.block - 1],
          item = block.items[exercise.item - 1];
        return (
          <fieldset
            key={index}
            className="grid gap-3 rounded border border-slate-600 p-3"
          >
            <legend>
              {block.name} · {item.exercise?.name ?? "Ejercicio"}
            </legend>
            <p>
              Prescrito: {item.sets * block.rounds}{" "}
              {block.kind === "circuit" ? "rondas" : "series"} × {item.target}{" "}
              {item.mode === "reps" ? "repeticiones" : "segundos"}
              {item.load !== null ? " · " + item.load + " kg" : ""}
              {item.distance !== null ? " · " + item.distance + " m" : ""}
            </p>
            <label>
              <input
                type="checkbox"
                checked={exercise.skipped}
                onChange={(e) =>
                  updateExercise(
                    index,
                    e.target.checked ? [] : [emptySet()],
                    e.target.checked,
                  )
                }
              />
              Omitir {item.exercise?.name ?? "ejercicio"}
            </label>
            {exercise.sets.map((set, si) => (
              <fieldset
                key={si}
                className="grid gap-2 border-t border-slate-700 pt-2"
              >
                <legend>Serie {si + 1}</legend>
                {(
                  [
                    item.mode,
                    ...(item.exercise?.metrics.includes("load")
                      ? ["load"]
                      : []),
                    ...(item.exercise?.metrics.includes("distance")
                      ? ["distance"]
                      : []),
                  ] as (keyof PerformedSet)[]
                ).map((metric) => (
                  <label key={metric}>
                    {
                      {
                        reps: "Repeticiones realizadas",
                        seconds: "Duración realizada (s)",
                        load: "Carga realizada (kg)",
                        distance: "Distancia realizada (m)",
                      }[metric]
                    }
                    <input
                      type="number"
                      min={metric === "load" ? 0 : 1}
                      max={
                        {
                          reps: 500,
                          seconds: 14400,
                          load: 1000,
                          distance: 1000000,
                        }[metric]
                      }
                      step={
                        metric === "reps" || metric === "seconds" ? 1 : "any"
                      }
                      value={set[metric] ?? ""}
                      onChange={(e) =>
                        updateExercise(
                          index,
                          exercise.sets.map((s, j) =>
                            j === si
                              ? {
                                  ...s,
                                  [metric]:
                                    e.target.value === ""
                                      ? null
                                      : e.target.valueAsNumber,
                                }
                              : s,
                          ),
                        )
                      }
                    />
                  </label>
                ))}
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() =>
                    updateExercise(
                      index,
                      exercise.sets.filter((_, j) => j !== si),
                    )
                  }
                >
                  Quitar serie {si + 1}
                </button>
              </fieldset>
            ))}
            {!exercise.skipped && (
              <button
                type="button"
                className="secondary-button"
                disabled={exercise.sets.length >= 60}
                onClick={() =>
                  updateExercise(index, [...exercise.sets, emptySet()])
                }
              >
                Añadir serie
              </button>
            )}
          </fieldset>
        );
      })}
      <label>
        Notas del entrenamiento
        <textarea
          maxLength={2000}
          value={result.notes}
          onChange={(e) => update({ ...result, notes: e.target.value })}
        />
      </label>
      {correction && (
        <label>
          Motivo de corrección
          <textarea name="reason" required maxLength={300} />
        </label>
      )}
      {(localError || state.error) && (
        <p role="alert">{localError ?? state.error}</p>
      )}
      {state.message && <p role="status">{state.message}</p>}
      <div className="flex flex-wrap gap-3">
        {correction ? (
          <button
            className="primary-button"
            disabled={pending}
            name="intent"
            value="correct"
          >
            Guardar corrección
          </button>
        ) : (
          <>
            <button
              className="secondary-button"
              disabled={pending}
              name="intent"
              value="save"
            >
              Guardar avance
            </button>
            <button
              className="primary-button"
              disabled={pending}
              name="intent"
              value="finish"
            >
              Finalizar entrenamiento
            </button>
          </>
        )}
      </div>
    </form>
  );
}
