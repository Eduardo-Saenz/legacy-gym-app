import { ExerciseForm } from "@/components/exercise-form";
import { Panel, Portal } from "@/components/portal";
import { coachPlanning } from "@/modules/planning/context";
import { planningRows } from "@/modules/planning/records";
export default async function ExercisesPage() {
  const { db, memberships } = await coachPlanning();
  const catalog = await planningRows(db, "planning_exercises");
  return (
    <Portal title="Catálogo de ejercicios" back="/coach/planificacion">
      {memberships.map((m) => (
        <Panel key={m.id} title={m.organizations?.name ?? "Organización"}>
          <details>
            <summary>Crear ejercicio</summary>
            <ExerciseForm member={m.id} />
          </details>
          {catalog
            .filter((e) => e.membership_id === m.id)
            .map((e) => (
              <details key={e.id}>
                <summary>
                  {e.name}
                  {e.archived ? " · Archivado" : ""}
                </summary>
                <ExerciseForm member={m.id} exercise={e} />
              </details>
            ))}
        </Panel>
      ))}
    </Portal>
  );
}
