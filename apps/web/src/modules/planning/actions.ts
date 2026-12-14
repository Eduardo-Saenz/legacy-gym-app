"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { verifiedSession } from "@/server/session";
import { field, uuid, type ActionState } from "@/modules/access/input";
import { metrics, validateSession, videoEmbed } from "./model";

function parse(form: FormData, key: string): unknown {
  try {
    return JSON.parse(field(form, key));
  } catch {
    return null;
  }
}
const id = (form: FormData, key: string) => {
  const value = field(form, key);
  return uuid(value) ? value : null;
};
const version = (form: FormData, key: string) => {
  const value = field(form, key);
  return /^\d{1,9}$/.test(value) ? Number(value) : null;
};
const failure = (code?: string, message?: string): ActionState => {
  if (code === "PT409")
    return {
      error:
        "Otro cambio se guardó primero. Recarga y revisa la versión vigente.",
    };
  if (code === "42501")
    return { error: "El recurso no está disponible para esta cuenta." };
  return {
    error:
      code === "22023"
        ? (message ?? "Revisa los valores de planificación.")
        : "No se pudo guardar. Revisa los campos e inténtalo de nuevo.",
  };
};

export async function saveExercise(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { db } = await verifiedSession(true);
  const member = id(form, "membership");
  const name = field(form, "name").trim();
  const instructions = field(form, "technique").trim();
  const compatible = [...new Set(form.getAll("metric"))];
  const category = field(form, "category");
  const video = field(form, "video").trim() || null;
  if (
    !member ||
    !name ||
    name.length > 120 ||
    !instructions ||
    instructions.length > 4000 ||
    !["strength", "cardio", "mobility"].includes(category) ||
    !compatible.every((m) => metrics.some((allowed) => allowed === m)) ||
    !compatible.some((m) => m === "reps" || m === "seconds") ||
    (video && !videoEmbed(video))
  )
    return {
      error:
        "Revisa el nombre, las instrucciones, las métricas y el enlace de video.",
    };
  const { error } = await db.schema("gym_api").rpc("save_planning_exercise", {
    member,
    target: id(form, "id"),
    expected: version(form, "revision"),
    exercise_name: name,
    exercise_description: field(form, "description"),
    instructions,
    material: field(form, "equipment"),
    exercise_category: category,
    compatible,
    video,
    visible: field(form, "published") === "on",
    archive: field(form, "archived") === "on",
  });
  if (error) return failure(error.code, error.message);
  revalidatePath("/coach/planificacion/ejercicios");
  revalidatePath("/cliente/planificacion/biblioteca");
  redirect("/coach/planificacion/ejercicios");
}

export async function saveTemplate(
  _: ActionState,
  form: FormData,
): Promise<ActionState & { saved?: string }> {
  const { db } = await verifiedSession(true);
  const member = id(form, "membership");
  const name = field(form, "name").trim();
  const document = parse(form, "document");
  const invalid = validateSession(document);
  if (!member || !name || name.length > 120)
    return { error: "Selecciona una organización y escribe el nombre." };
  if (invalid) return { error: invalid };
  const { data, error } = await db
    .schema("gym_api")
    .rpc("save_planning_template", {
      member,
      target: id(form, "id"),
      expected: version(form, "revision"),
      template_name: name,
      document,
      publish: field(form, "publish") === "yes",
      copy_version: id(form, "copy"),
    });
  if (error) return failure(error.code, error.message);
  revalidatePath("/coach/planificacion", "layout");
  return {
    message:
      field(form, "publish") === "yes"
        ? "Versión publicada."
        : "Borrador guardado.",
    saved: String(data),
  };
}

export async function publishProgram(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { db } = await verifiedSession(true);
  const member = id(form, "membership");
  const entries = parse(form, "entries");
  const frequency = version(form, "frequency");
  const name = field(form, "name").trim();
  if (
    !member ||
    !name ||
    name.length > 120 ||
    !frequency ||
    frequency > 7 ||
    !Array.isArray(entries) ||
    entries.length < 1 ||
    entries.length > 52
  )
    return { error: "Revisa el nombre, la frecuencia y la secuencia." };
  const { data, error } = await db
    .schema("gym_api")
    .rpc("publish_planning_program", {
      member,
      target: id(form, "id"),
      expected: version(form, "revision"),
      program_name: name,
      frequency,
      entries,
      personal_client: id(form, "client"),
    });
  if (error) return failure(error.code, error.message);
  revalidatePath("/coach/planificacion", "layout");
  redirect("/coach/planificacion/programas/" + data);
}

export async function assignProgram(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { db } = await verifiedSession(true);
  const target_client = id(form, "client");
  const program_version = id(form, "program");
  if (!target_client || !program_version || field(form, "confirmed") !== "on")
    return { error: "Revisa y confirma la asignación." };
  const { error } = await db.schema("gym_api").rpc("assign_planning_program", {
    target_client,
    program_version,
    observed_assignment: id(form, "assignment"),
    observed_revision: version(form, "revision"),
    replace_existing: field(form, "replace") === "on",
  });
  if (error) return failure(error.code, error.message);
  revalidatePath("/cliente");
  revalidatePath("/cliente/planificacion");
  revalidatePath("/coach/clientes/" + target_client);
  redirect("/coach/clientes/" + target_client + "/planificacion");
}
