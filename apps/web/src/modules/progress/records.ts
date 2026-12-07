import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  progressWindow,
  weeklyFrequency,
  measurementEvolution,
  type MeasurementPoint,
  type ValueRevision,
} from "./model";
const pageSize = 500;
async function allPages<T>(
  read: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: unknown }>,
) {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await read(from, from + pageSize - 1);
    if (error || !data) throw new Error("No se pudo consultar el progreso.");
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}
export type ProgressPermissions = { workouts: boolean; measurements: boolean };
export async function loadProgress(
  db: SupabaseClient,
  client: string,
  permissions: ProgressPermissions,
  now = new Date(),
) {
  const schema = db.schema("gym_api");
  const training = async () => {
    const [{ count, error }, completed] = await Promise.all([
      schema
        .from("workout_sessions")
        .select("id", { count: "exact", head: true })
        .eq("client_id", client)
        .not("completed_at", "is", null)
        .lte("completed_at", now.toISOString()),
      allPages<{ id: string; completed_at: string }>((from, to) =>
        schema
          .from("workout_sessions")
          .select("id,completed_at")
          .eq("client_id", client)
          .gte("completed_at", progressWindow(now).start + "T00:00:00Z")
          .lte("completed_at", now.toISOString())
          .order("completed_at")
          .order("id")
          .range(from, to)
          .returns<{ id: string; completed_at: string }[]>(),
      ),
    ]);
    if (error || count === null)
      throw new Error("No se pudo consultar el progreso de entrenamientos.");
    return { total: count, weeks: weeklyFrequency(completed, now) };
  };
  const measuring = async () => {
    const [rows, revisions] = await Promise.all([
      allPages<MeasurementPoint>((from, to) =>
        schema
          .from("measurements")
          .select("id,kind,measured_on,recorded_at,original_value")
          .eq("client_id", client)
          .order("measured_on")
          .order("id")
          .range(from, to)
          .returns<MeasurementPoint[]>(),
      ),
      allPages<ValueRevision>((from, to) =>
        schema
          .from("measurement_revisions")
          .select("measurement_id,version,new_value")
          .eq("client_id", client)
          .order("measurement_id")
          .order("version")
          .range(from, to)
          .returns<ValueRevision[]>(),
      ),
    ]);
    return {
      weight: measurementEvolution(rows, revisions, "weight"),
      height: measurementEvolution(rows, revisions, "height"),
    };
  };
  const [workouts, measurements] = await Promise.all([
    permissions.workouts ? training() : null,
    permissions.measurements ? measuring() : null,
  ]);
  return { workouts, measurements };
}
