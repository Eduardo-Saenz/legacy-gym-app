"use server";
import { revalidatePath } from "next/cache";
import { verifiedSession } from "@/server/session";
import { field, type ActionState } from "./input";
import { declareAdult } from "./admission";
export async function confirmAdult(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { db } = await verifiedSession(true);
  if (field(form, "adult") !== "on")
    return { error: "Confirma que eres una persona adulta." };
  const { error } = await declareAdult(db, true);
  if (error)
    return { error: "No se pudo registrar la declaración. Revisa tu sesión." };
  revalidatePath("/cliente");
  return { message: "Declaración registrada." };
}
