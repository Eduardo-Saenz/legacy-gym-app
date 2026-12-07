import "server-only";
import { notFound, redirect } from "next/navigation";
import { verifiedSession } from "@/server/session";
import { activeClients, ownClient } from "@/modules/clients/records";
import { uuid } from "@/modules/access/input";
import { loadProgress } from "./records";
export async function clientProgress(clientId?: string) {
  const { db, actor } = await verifiedSession();
  if (clientId) {
    if (!uuid(clientId)) notFound();
    const client = (await activeClients(db)).find(
      (c) => c.client_id === clientId,
    );
    if (!client) notFound();
    const data = await loadProgress(db, clientId, {
      workouts: client.scopes.includes("workout_read"),
      measurements: client.scopes.includes("measurement_read"),
    });
    return {
      data,
      prefix: "/coach/clientes/" + clientId,
      title: "Progreso del cliente",
    };
  }
  const client = await ownClient(db, actor);
  if (!client) redirect("/cuenta");
  return {
    data: await loadProgress(db, client.id, {
      workouts: true,
      measurements: true,
    }),
    prefix: "/cliente",
    title: "Mi progreso",
  };
}
