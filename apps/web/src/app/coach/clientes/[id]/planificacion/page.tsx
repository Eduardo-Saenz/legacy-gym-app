import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { AssignmentHistory } from "@/components/assignment-history";
import { Panel, Portal } from "@/components/portal";
import { activeClients } from "@/modules/clients/records";
import { assignProgram } from "@/modules/planning/actions";
import { assignmentHistory } from "@/modules/planning/assignments";
import { coachPlanning } from "@/modules/planning/context";
import { planningRows } from "@/modules/planning/records";
import { uuid } from "@/modules/access/input";
export default async function ClientPlanning({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!uuid(id)) notFound();
  const { db } = await coachPlanning();
  const client = (await activeClients(db)).find((c) => c.client_id === id);
  if (!client) notFound();
  const read = client.scopes.includes("planning_read");
  const canAssign = read && client.scopes.includes("planning_assign");
  const [history, programs, versions] = await Promise.all([
    read ? assignmentHistory(db, id) : [],
    canAssign ? planningRows(db, "planning_programs") : [],
    canAssign ? planningRows(db, "planning_program_versions") : [],
  ]);
  const current = history.find((h) => h.assignment.current)?.assignment;
  const choices = versions.filter((v) =>
    programs.some(
      (p) => p.id === v.program_id && (!p.client_id || p.client_id === id),
    ),
  );
  return (
    <Portal
      title={"Rutinas · " + (client.full_name ?? "Cliente activo")}
      back={"/coach/clientes/" + id}
    >
      {!read && (
        <Panel title="Autorización pendiente">
          <p>El cliente debe conceder el permiso para consultar sus rutinas.</p>
        </Panel>
      )}
      {read && <AssignmentHistory history={history} />}
      {canAssign ? (
        <Panel title="Asignar rutina publicada">
          <ActionForm action={assignProgram} label="Confirmar asignación">
            <input type="hidden" name="client" value={id} />
            <input type="hidden" name="assignment" value={current?.id ?? ""} />
            <input
              type="hidden"
              name="revision"
              value={current?.revision ?? ""}
            />
            <label>
              Programa y versión
              <select name="program" required>
                <option value="">Selecciona una versión publicada</option>
                {choices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} · v{v.version}
                  </option>
                ))}
              </select>
            </label>
            {current && (
              <label>
                <input type="checkbox" name="replace" />
                Cerrar la rutina vigente y crear una asignación nueva
              </label>
            )}
            <p>
              Las asignaciones anteriores se conservan. Publicar una versión
              nueva no actualiza automáticamente la del cliente.
            </p>
            <label>
              <input type="checkbox" name="confirmed" required />
              Confirmo la versión que voy a asignar
            </label>
          </ActionForm>
        </Panel>
      ) : (
        read && (
          <p>El cliente debe autorizar también la asignación de rutinas.</p>
        )
      )}
    </Portal>
  );
}
