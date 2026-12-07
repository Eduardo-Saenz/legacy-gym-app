import Link from "next/link";
import { notFound } from "next/navigation";
import { SessionEditor } from "@/components/planning-editor";
import { SessionPreview } from "@/components/planning-preview";
import { Panel, Portal } from "@/components/portal";
import { coachPlanning } from "@/modules/planning/context";
import { planningRows } from "@/modules/planning/records";
import { uuid } from "@/modules/access/input";
export default async function TemplatePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ member?: string; copy?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  if (id !== "nueva" && !uuid(id)) notFound();
  const context = await coachPlanning(query.member);
  const template =
    id === "nueva"
      ? undefined
      : (
          await planningRows(context.db, "planning_templates", {
            column: "id",
            value: id,
          })
        )[0];
  if (id !== "nueva" && !template) notFound();
  const member = template?.membership_id ?? context.member;
  const [catalog, versions] = await Promise.all([
    planningRows(context.db, "planning_exercises", {
      column: "membership_id",
      value: member,
    }),
    planningRows(context.db, "planning_session_versions"),
  ]);
  const copy = query.copy
    ? versions.find((v) => v.id === query.copy)
    : undefined;
  if (query.copy && (!copy || !uuid(query.copy))) notFound();
  return (
    <Portal
      title={template?.name ?? "Nueva plantilla de sesión"}
      back="/coach/planificacion"
    >
      <Panel title="Editor de sesión">
        <SessionEditor
          key={template?.revision ?? "new"}
          member={member}
          catalog={catalog}
          template={template}
          copy={copy}
        />
      </Panel>
      {versions
        .filter((v) => v.template_id === id)
        .sort((a, b) => b.version - a.version)
        .map((v) => (
          <Panel key={v.id} title={"Versión publicada " + v.version}>
            <Link
              href={
                "/coach/planificacion/plantillas/nueva?member=" +
                member +
                "&copy=" +
                v.id
              }
            >
              Crear copia editable
            </Link>
            <SessionPreview session={v.content} />
          </Panel>
        ))}
    </Portal>
  );
}
