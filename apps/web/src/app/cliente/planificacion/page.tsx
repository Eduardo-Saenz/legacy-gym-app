import Link from "next/link";
import { redirect } from "next/navigation";
import { AssignmentHistory } from "@/components/assignment-history";
import { Portal } from "@/components/portal";
import { ownClient } from "@/modules/clients/records";
import { assignmentHistory } from "@/modules/planning/assignments";
import { verifiedSession } from "@/server/session";
export default async function MyPlanning() {
  const { db, actor } = await verifiedSession();
  const client = await ownClient(db, actor);
  if (!client) redirect("/cuenta");
  const history = await assignmentHistory(db, client.id);
  return (
    <Portal title="Mis rutinas" back="/cliente">
      <Link href="/cliente/planificacion/biblioteca">
        Biblioteca de ejercicios
      </Link>
      <Link href="/cliente/entrenamientos">
        Registrar o retomar un entrenamiento
      </Link>
      <AssignmentHistory history={history} />
    </Portal>
  );
}
