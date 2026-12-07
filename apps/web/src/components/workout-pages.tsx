import Link from "next/link";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { Portal, Panel } from "./portal";
import { ActionForm } from "./action-form";
import { SessionPreview } from "./planning-preview";
import { WorkoutEditor } from "./workout-editor";
import { WorkoutResultView } from "./workout-result";
import { workoutContext } from "@/modules/workouts/context";
import { workouts, workoutDetail } from "@/modules/workouts/records";
import { beginWorkout } from "@/modules/workouts/actions";
import { assignmentHistory } from "@/modules/planning/assignments";
import { uuid } from "@/modules/access/input";
export async function WorkoutListPage({ clientId }: { clientId?: string }) {
  const context = await workoutContext(clientId);
  const { db, client, prefix, read, write, planning } = context;
  const [history, assignments] = await Promise.all([
    read ? workouts(db, client) : [],
    write && planning ? assignmentHistory(db, client) : [],
  ]);
  const current = assignments.find((a) => a.assignment.current);
  const latest = current?.entries[0];
  const open = history.find((w) => !w.completed_at);
  return (
    <Portal title="Entrenamientos" back={prefix}>
      {!read && (
        <Panel title="Autorización pendiente">
          <p>El cliente debe autorizar la consulta de sus entrenamientos.</p>
        </Panel>
      )}
      {open && (
        <Panel title="Entrenamiento en curso">
          <Link href={prefix + "/entrenamientos/" + open.id}>
            Retomar {open.name}
          </Link>
        </Panel>
      )}
      {read && write && !open && (
        <Panel title="Iniciar entrenamiento">
          {current && latest?.detail ? (
            latest.detail.entries.map((e) => (
              <ActionForm
                key={e.position}
                action={beginWorkout}
                label={"Iniciar " + e.session.name}
              >
                <input type="hidden" name="client" value={client} />
                <input
                  type="hidden"
                  name="assignment"
                  value={current.assignment.id}
                />
                <input
                  type="hidden"
                  name="revision"
                  value={current.assignment.revision}
                />
                <input type="hidden" name="position" value={e.position} />
                <input type="hidden" name="request" value={randomUUID()} />
                <input
                  type="hidden"
                  name="portal"
                  value={clientId ? "coach" : "client"}
                />
                <p>
                  Sesión {e.position}: {e.session.name}
                </p>
              </ActionForm>
            ))
          ) : (
            <p>
              {planning
                ? "Necesitas una rutina asignada vigente para iniciar un entrenamiento."
                : "El cliente debe autorizar también la consulta de su planificación para iniciar sesiones."}
            </p>
          )}
        </Panel>
      )}
      {read && !write && (
        <p>
          El cliente debe autorizar el registro de entrenamientos para que
          puedas capturarlos.
        </p>
      )}
      {read && (
        <Panel title="Historial de entrenamientos">
          {!history.length && <p>Todavía no hay entrenamientos registrados.</p>}
          <ul className="grid gap-3">
            {history.map((w) => (
              <li key={w.id}>
                <Link href={prefix + "/entrenamientos/" + w.id}>
                  {w.name} · {w.completed_at ? "Finalizado" : "En curso"} ·{" "}
                  {w.started_at.slice(0, 10)}
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </Portal>
  );
}
export async function WorkoutDetailPage({
  id,
  clientId,
}: {
  id: string;
  clientId?: string;
}) {
  if (!uuid(id)) notFound();
  const context = await workoutContext(clientId);
  const { db, client, prefix, write, correct, actor } = context;
  const detail = await workoutDetail(db, id);
  if (!detail || detail.workout.client_id !== client) notFound();
  const { workout, revisions, current } = detail;
  return (
    <Portal
      title={
        workout.name +
        " · " +
        (workout.completed_at ? "Finalizado" : "En curso")
      }
      back={prefix + "/entrenamientos"}
    >
      <Link href={prefix + "/entrenamientos"}>Volver a entrenamientos</Link>
      <p>
        Iniciado el {workout.started_at.slice(0, 16).replace("T", " ")} UTC ·{" "}
        {workout.started_by === actor
          ? "Iniciado por ti"
          : "Iniciado por otra cuenta autorizada"}
      </p>
      <details>
        <summary>Ver prescripción original</summary>
        <SessionPreview session={workout.prescription} />
      </details>
      {!workout.completed_at && write ? (
        <Panel title="Registrar lo realizado">
          <WorkoutEditor key={workout.id} workout={workout} initial={current} />
        </Panel>
      ) : (
        <Panel title="Lo realizado">
          <WorkoutResultView
            result={current}
            prescription={workout.prescription}
          />
        </Panel>
      )}
      {workout.completed_at && correct && (
        <Panel title="Corregir entrenamiento">
          <details>
            <summary>Añadir una corrección</summary>
            <WorkoutEditor
              key={workout.id}
              workout={workout}
              initial={current}
              correction
            />
          </details>
        </Panel>
      )}
      {!!revisions.length && (
        <Panel title="Original y revisiones">
          {[...revisions].reverse().map((r, i) => (
            <details key={r.revision}>
              <summary>
                {i === 0 ? "Registro original" : "Corrección " + i} ·{" "}
                {r.recorded_at.slice(0, 16).replace("T", " ")} UTC ·{" "}
                {r.recorded_by === actor ? "Tú" : "Otra cuenta autorizada"}
              </summary>
              <p>Motivo: {r.reason}</p>
              <WorkoutResultView
                result={r.result}
                prescription={workout.prescription}
              />
            </details>
          ))}
        </Panel>
      )}
    </Portal>
  );
}
