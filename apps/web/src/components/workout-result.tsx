import type { Session } from "@/modules/planning/model";
import type { WorkoutResult } from "@/modules/workouts/model";
export function WorkoutResultView({
  result,
  prescription,
}: {
  result: WorkoutResult;
  prescription: Session;
}) {
  return (
    <div className="grid gap-3">
      {result.notes && <p className="whitespace-pre-wrap">{result.notes}</p>}
      {result.exercises.map((e, i) => {
        const exercise = prescription.blocks[e.block - 1].items[e.item - 1];
        return (
          <section key={i}>
            <h3 className="font-semibold">
              {exercise.exercise?.name ?? "Ejercicio"}
            </h3>
            {e.skipped ? (
              <p>Omitido</p>
            ) : (
              <ol className="list-decimal pl-5">
                {e.sets.map((s, j) => (
                  <li key={j}>
                    {s.reps !== null
                      ? s.reps + " repeticiones"
                      : s.seconds !== null
                        ? s.seconds + " s"
                        : "Sin registrar"}
                    {s.load !== null ? " · " + s.load + " kg" : ""}
                    {s.distance !== null ? " · " + s.distance + " m" : ""}
                  </li>
                ))}
              </ol>
            )}
          </section>
        );
      })}
    </div>
  );
}
