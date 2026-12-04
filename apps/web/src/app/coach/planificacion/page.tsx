import Link from "next/link";
import { Panel, Portal } from "@/components/portal";
import { coachPlanning } from "@/modules/planning/context";
import { planningRows } from "@/modules/planning/records";

export default async function PlanningPage() {
  const { db, memberships } = await coachPlanning();
  const [templates, programs, versions] = await Promise.all([
    planningRows(db, "planning_templates"),
    planningRows(db, "planning_programs"),
    planningRows(db, "planning_program_versions"),
  ]);
  return (
    <Portal title="Planificación" back="/coach">
      <Link href="/coach/planificacion/ejercicios">Catálogo de ejercicios</Link>
      {memberships.map((m) => (
        <Panel key={m.id} title={m.organizations?.name ?? "Organización"}>
          <Link href={"/coach/planificacion/plantillas/nueva?member=" + m.id}>
            Crear plantilla de sesión
          </Link>
          <ul>
            {templates
              .filter((t) => t.membership_id === m.id)
              .map((t) => (
                <li key={t.id}>
                  <Link href={"/coach/planificacion/plantillas/" + t.id}>
                    {t.name}
                  </Link>{" "}
                  ·{" "}
                  {t.latest_version
                    ? "Publicada · v" + t.latest_version
                    : "Borrador"}
                </li>
              ))}
          </ul>
          <Link href={"/coach/planificacion/programas/nuevo?member=" + m.id}>
            Crear programa de rutinas
          </Link>
          <ul>
            {programs
              .filter((p) => p.membership_id === m.id)
              .map((p) => (
                <li key={p.id}>
                  <Link href={"/coach/planificacion/programas/" + p.id}>
                    {versions.find(
                      (v) =>
                        v.program_id === p.id && v.version === p.latest_version,
                    )?.name ?? "Programa"}
                  </Link>{" "}
                  · v{p.latest_version}
                </li>
              ))}
          </ul>
        </Panel>
      ))}
    </Portal>
  );
}
