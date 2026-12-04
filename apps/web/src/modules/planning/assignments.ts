import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { planningRows, programDetail } from "./records";
export async function assignmentHistory(db: SupabaseClient, client: string) {
  const assignments = await planningRows(db, "planning_assignment_status", {
    column: "client_id",
    value: client,
  });
  const history = await Promise.all(
    assignments.map(async (assignment) => {
      const revisions = await planningRows(
        db,
        "planning_assignment_revisions",
        { column: "assignment_id", value: assignment.id },
      );
      const entries = await Promise.all(
        revisions
          .sort((a, b) => b.revision - a.revision)
          .map(async (revision) => ({
            revision,
            detail: await programDetail(db, revision.program_version_id),
          })),
      );
      return { assignment, entries };
    }),
  );
  return history.sort(
    (a, b) => Number(b.assignment.current) - Number(a.assignment.current),
  );
}
