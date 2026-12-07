"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { verifiedSession } from "@/server/session";
import { field, uuid, type ActionState } from "@/modules/access/input";
import { startWorkout, saveWorkout, workoutFailure } from "./commands";
const integer = (value: string, min: number, max: number) =>
  /^\d{1,9}$/.test(value) && Number(value) >= min && Number(value) <= max
    ? Number(value)
    : null;
export async function beginWorkout(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { db } = await verifiedSession(true);
  const client = field(form, "client"),
    assignment = field(form, "assignment"),
    request = field(form, "request");
  const revision = integer(field(form, "revision"), 1, 999999999),
    position = integer(field(form, "position"), 1, 52);
  if (
    !uuid(client) ||
    !uuid(assignment) ||
    !uuid(request) ||
    revision === null ||
    position === null
  )
    return { error: "Selecciona una sesión de la rutina vigente." };
  const { data, error } = await startWorkout(db, {
    client,
    assignment,
    request,
    revision,
    position,
  });
  if (error) return workoutFailure(error.code);
  revalidatePath("/cliente/entrenamientos");
  revalidatePath("/coach/clientes/" + client + "/entrenamientos");
  const prefix =
    field(form, "portal") === "coach"
      ? "/coach/clientes/" + client
      : "/cliente";
  redirect(prefix + "/entrenamientos/" + data);
}
export async function persistWorkout(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { db } = await verifiedSession(true);
  const id = field(form, "id"),
    revision = integer(field(form, "revision"), 0, 999999999);
  if (!uuid(id) || revision === null)
    return { error: "Entrenamiento no válido." };
  let document: unknown;
  try {
    document = JSON.parse(field(form, "document"));
  } catch {
    return { error: "Registro no válido." };
  }
  const result = await saveWorkout(db, {
    id,
    revision,
    document,
    finish: field(form, "intent") === "finish",
    reason: field(form, "intent") === "correct" ? field(form, "reason") : null,
  });
  if (!result.state.error && result.client) {
    revalidatePath("/cliente/progreso");
    revalidatePath("/coach/clientes/" + result.client + "/progreso");
    revalidatePath("/cliente/entrenamientos", "layout");
    revalidatePath(
      "/coach/clientes/" + result.client + "/entrenamientos",
      "layout",
    );
  }
  return result.state;
}
