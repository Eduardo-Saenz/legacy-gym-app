import { redirect } from "next/navigation";
import { ExerciseCard } from "@/components/planning-preview";
import { Panel, Portal } from "@/components/portal";
import { ownClient } from "@/modules/clients/records";
import { planningRows } from "@/modules/planning/records";
import { verifiedSession } from "@/server/session";
export default async function Library() {
  const { db, actor } = await verifiedSession();
  if (!(await ownClient(db, actor))) redirect("/cuenta");
  const exercises = await planningRows(db, "planning_exercises");
  return (
    <Portal title="Biblioteca de ejercicios" back="/cliente/planificacion">
      {!exercises.length && (
        <p>Tu coach todavía no ha compartido ejercicios.</p>
      )}
      {exercises.map((e) => (
        <Panel key={e.id} title={e.name}>
          <ExerciseCard exercise={{ ...e, videoUrl: e.video_url }} />
        </Panel>
      ))}
    </Portal>
  );
}
