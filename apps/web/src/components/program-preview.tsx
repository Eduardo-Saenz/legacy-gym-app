import { SessionPreview } from "./planning-preview";
import type { programDetail } from "@/modules/planning/records";
export function ProgramPreview({
  detail,
}: {
  detail: NonNullable<Awaited<ReturnType<typeof programDetail>>>;
}) {
  return (
    <div className="grid gap-4">
      <p>
        {detail.program.name} · v{detail.program.version} ·{" "}
        {detail.program.weekly_frequency} sesiones por semana
      </p>
      {detail.entries.map((e) => (
        <details key={e.position}>
          <summary>
            Sesión {e.position}: {e.session.name}
            {e.suggested_on ? " · " + e.suggested_on : ""}
          </summary>
          <SessionPreview session={e.session.content} />
        </details>
      ))}
    </div>
  );
}
