import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Session } from "@/modules/planning/model";
import type { WorkoutResult } from "./model";
export type Workout = {
  id: string;
  client_id: string;
  assignment_id: string;
  assignment_revision: number;
  position: number;
  session_version_id: string;
  name: string;
  prescription: Session;
  result: WorkoutResult;
  revision: number;
  started_by: string;
  started_at: string;
  completed_at: string | null;
};
export type WorkoutRevision = {
  workout_id: string;
  revision: number;
  result: WorkoutResult;
  reason: string;
  recorded_by: string;
  recorded_at: string;
};
const fields =
  "id,client_id,assignment_id,assignment_revision,position,session_version_id,name,prescription,result,revision,started_by,started_at,completed_at";
export async function workouts(db: SupabaseClient, client: string) {
  const { data, error } = await db
    .schema("gym_api")
    .from("workout_sessions")
    .select(fields)
    .eq("client_id", client)
    .order("started_at", { ascending: false })
    .returns<Workout[]>();
  if (error)
    throw new Error("No se pudo consultar el historial de entrenamientos.");
  return data;
}
export async function workoutDetail(db: SupabaseClient, id: string) {
  const { data: workout, error } = await db
    .schema("gym_api")
    .from("workout_sessions")
    .select(fields)
    .eq("id", id)
    .maybeSingle<Workout>();
  if (error) throw new Error("No se pudo consultar el entrenamiento.");
  if (!workout) return null;
  const { data: revisions, error: revisionError } = await db
    .schema("gym_api")
    .from("workout_revisions")
    .select("workout_id,revision,result,reason,recorded_by,recorded_at")
    .eq("workout_id", id)
    .order("revision", { ascending: false })
    .returns<WorkoutRevision[]>();
  if (revisionError)
    throw new Error("No se pudieron consultar las revisiones.");
  return {
    workout,
    revisions,
    current: revisions[0]?.result ?? workout.result,
  };
}
