import { notFound } from "next/navigation";
import { ProgramEditor } from "@/components/planning-editor";
import { ProgramPreview } from "@/components/program-preview";
import { Panel, Portal } from "@/components/portal";
import { coachPlanning } from "@/modules/planning/context";
import { planningRows, programDetail } from "@/modules/planning/records";
import { uuid } from "@/modules/access/input";
export default async function ProgramPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ member?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  if (id !== "nuevo" && !uuid(id)) notFound();
  const context = await coachPlanning(query.member);
  const program =
    id === "nuevo"
      ? undefined
      : (
          await planningRows(context.db, "planning_programs", {
            column: "id",
            value: id,
          })
        )[0];
  if (id !== "nuevo" && !program) notFound();
  const member = program?.membership_id ?? context.member;
  const [templates, sessions, versions] = await Promise.all([
    planningRows(context.db, "planning_templates", {
      column: "membership_id",
      value: member,
    }),
    planningRows(context.db, "planning_session_versions"),
    planningRows(context.db, "planning_program_versions", {
      column: "program_id",
      value: id === "nuevo" ? "00000000-0000-0000-0000-000000000000" : id,
    }),
  ]);
  const details = await Promise.all(
    versions
      .sort((a, b) => b.version - a.version)
      .map((v) => programDetail(context.db, v.id)),
  );
  const latest = details[0];
  return (
    <Portal
      title={latest?.program.name ?? "Nuevo programa de rutinas"}
      back="/coach/planificacion"
    >
      <Panel title={program ? "Publicar una nueva versión" : "Crear programa"}>
        <p>
          Publicar conserva las versiones anteriores. Para entregarlo, abre la
          planificación de un cliente y confirma la asignación.
        </p>
        <ProgramEditor
          member={member}
          client={program?.client_id ?? undefined}
          sessions={sessions.filter((s) =>
            templates.some((t) => t.id === s.template_id),
          )}
          initial={
            latest
              ? {
                  id: program!.id,
                  version: program!.latest_version,
                  name: latest.program.name,
                  frequency: latest.program.weekly_frequency,
                  entries: latest.entries.map((e) => ({
                    sessionVersionId: e.session_version_id,
                    suggestedOn: e.suggested_on,
                  })),
                }
              : undefined
          }
        />
      </Panel>
      {details.map(
        (d) =>
          d && (
            <Panel key={d.program.id} title={"Versión " + d.program.version}>
              <ProgramPreview detail={d} />
            </Panel>
          ),
      )}
    </Portal>
  );
}
