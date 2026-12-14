import "server-only";
import { notFound, redirect } from "next/navigation";
import { coachMemberships } from "@/modules/clients/records";
import { verifiedSession } from "@/server/session";

export async function coachPlanning(member?: string) {
  const { db, actor } = await verifiedSession();
  const memberships = await coachMemberships(db, actor);
  if (!memberships.length) redirect("/cuenta");
  const selected = member
    ? memberships.find((m) => m.id === member)
    : memberships[0];
  if (!selected) notFound();
  return { db, actor, memberships, member: selected.id };
}
