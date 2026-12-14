import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ActionState } from "@/modules/access/input";
import { validateResult } from "./model";
import { workoutDetail } from "./records";
export type StartInput = {
  client: string;
  assignment: string;
  revision: number;
  position: number;
  request: string;
};
export type SaveInput = {
  id: string;
  revision: number;
  document: unknown;
  finish: boolean;
  reason: string | null;
};
export const workoutFailure = (code?: string): ActionState => ({
  error:
    code === "PT409"
      ? "El entrenamiento o la asignación cambió, o ya hay una sesión en curso. Recarga y retoma la sesión vigente."
      : code === "42501"
        ? "No tienes permiso para esta operación o la rutina ya no está vigente."
        : "No se pudo guardar. Revisa los valores y tus permisos.",
});
export async function startWorkout(db: SupabaseClient, input: StartInput) {
  return db.schema("gym_api").rpc("start_workout", {
    target_client: input.client,
    target_assignment: input.assignment,
    expected_assignment: input.revision,
    session_position: input.position,
    idempotency_key: input.request,
  });
}
export async function saveWorkout(db: SupabaseClient, input: SaveInput) {
  const detail = await workoutDetail(db, input.id);
  if (!detail) return { state: workoutFailure("42501") };
  const invalid = validateResult(
    input.document,
    detail.workout.prescription,
    input.finish || input.reason !== null,
  );
  if (invalid) return { state: { error: invalid } };
  if (
    input.reason !== null &&
    (!input.reason.trim() || [...input.reason].length > 300)
  )
    return { state: { error: "Escribe un motivo de hasta 300 caracteres." } };
  const { error } =
    input.reason !== null
      ? await db.schema("gym_api").rpc("correct_workout", {
          target: input.id,
          expected: input.revision,
          document: input.document,
          explanation: input.reason,
        })
      : await db.schema("gym_api").rpc("save_workout_progress", {
          target: input.id,
          expected: input.revision,
          document: input.document,
          finish: input.finish,
        });
  return {
    client: detail.workout.client_id,
    state: error
      ? workoutFailure(error.code)
      : {
          message:
            input.reason !== null
              ? "Corrección guardada."
              : input.finish
                ? "Entrenamiento finalizado."
                : "Avance guardado.",
        },
  };
}
