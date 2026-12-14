import { ProgramPreview } from "./program-preview";
import { Panel } from "./portal";
import type { assignmentHistory } from "@/modules/planning/assignments";
export function AssignmentHistory({
  history,
}: {
  history: Awaited<ReturnType<typeof assignmentHistory>>;
}) {
  if (!history.length)
    return (
      <Panel title="Mis rutinas">
        <p>Todavía no hay rutinas asignadas.</p>
      </Panel>
    );
  return (
    <>
      {history.map(({ assignment, entries }) => (
        <Panel
          key={assignment.id}
          title={assignment.current ? "Rutina vigente" : "Rutina anterior"}
        >
          {entries.map(
            ({ revision, detail }, i) =>
              detail && (
                <details
                  key={revision.revision}
                  open={assignment.current && i === 0}
                >
                  <summary>
                    {i === 0 ? "Última asignación" : "Asignación anterior"} ·{" "}
                    {detail.program.name} · {revision.created_at.slice(0, 10)}
                  </summary>
                  <ProgramPreview detail={detail} />
                </details>
              ),
          )}
        </Panel>
      ))}
    </>
  );
}
