import "server-only";
import { notFound, redirect } from "next/navigation";
import { activeClients, ownClient } from "@/modules/clients/records";
import { verifiedSession } from "@/server/session";
export async function workoutContext(clientId?: string) {
  const { db, actor } = await verifiedSession();
  if (!clientId) {
    const client = await ownClient(db, actor);
    if (!client) redirect("/cuenta");
    return {
      db,
      actor,
      client: client.id,
      read: true,
      write: true,
      correct: true,
      planning: true,
      prefix: "/cliente",
    };
  }
  const client = (await activeClients(db)).find(
    (c) => c.client_id === clientId,
  );
  if (!client) notFound();
  return {
    db,
    actor,
    client: clientId,
    read: client.scopes.includes("workout_read"),
    write:
      client.scopes.includes("workout_read") &&
      client.scopes.includes("workout_write"),
    correct:
      client.scopes.includes("workout_read") &&
      client.scopes.includes("workout_correct"),
    planning: client.scopes.includes("planning_read"),
    prefix: "/coach/clientes/" + clientId,
  };
}
