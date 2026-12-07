import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Exercise, Session } from "./model";

export type CatalogExercise = Omit<Exercise, "videoUrl"> & {
  id: string;
  membership_id: string;
  video_url: string | null;
  published: boolean;
  archived: boolean;
  revision: number;
};
export type Template = {
  id: string;
  membership_id: string;
  name: string;
  draft: Session;
  revision: number;
  latest_version: number;
};
export type SessionVersion = {
  id: string;
  template_id: string;
  version: number;
  name: string;
  content: Session;
};
export type Program = {
  id: string;
  membership_id: string;
  client_id: string | null;
  latest_version: number;
};
export type ProgramVersion = {
  id: string;
  program_id: string;
  version: number;
  name: string;
  weekly_frequency: number;
};
export type ProgramEntry = {
  program_version_id: string;
  session_version_id: string;
  position: number;
  suggested_on: string | null;
};
export type Assignment = {
  id: string;
  client_id: string;
  relationship_id: string;
  revision: number;
  current: boolean;
};
export type AssignmentRevision = {
  assignment_id: string;
  revision: number;
  program_version_id: string;
  created_at: string;
};
export type Membership = { id: string; organizations: { name: string } | null };

const projection = {
  planning_exercises:
    "id,membership_id,name,description,technique,equipment,category,metrics,video_url,published,archived,revision",
  planning_templates: "id,membership_id,name,draft,revision,latest_version",
  planning_session_versions: "id,template_id,version,name,content",
  planning_programs: "id,membership_id,client_id,latest_version",
  planning_program_versions: "id,program_id,version,name,weekly_frequency",
  planning_program_sessions:
    "program_version_id,session_version_id,position,suggested_on",
  planning_assignment_status: "id,client_id,relationship_id,revision,current",
  planning_assignment_revisions:
    "assignment_id,revision,program_version_id,created_at",
};
type Rows = {
  planning_exercises: CatalogExercise;
  planning_templates: Template;
  planning_session_versions: SessionVersion;
  planning_programs: Program;
  planning_program_versions: ProgramVersion;
  planning_program_sessions: ProgramEntry;
  planning_assignment_status: Assignment;
  planning_assignment_revisions: AssignmentRevision;
};
export async function planningRows<K extends keyof Rows>(
  db: SupabaseClient,
  table: K,
  filter?: { column: keyof Rows[K] & string; value: string },
): Promise<Rows[K][]> {
  const query = db.schema("gym_api").from(table).select(projection[table]);
  if (filter) query.eq(String(filter.column), filter.value);
  const { data, error } = await query.returns<Rows[K][]>();
  if (error) throw new Error("No se pudo consultar la planificación.");
  return data;
}
export async function programDetail(db: SupabaseClient, id: string) {
  const [[program], entries] = await Promise.all([
    planningRows(db, "planning_program_versions", { column: "id", value: id }),
    planningRows(db, "planning_program_sessions", {
      column: "program_version_id",
      value: id,
    }),
  ]);
  if (!program) return null;
  const { data, error } = await db
    .schema("gym_api")
    .from("planning_session_versions")
    .select(projection.planning_session_versions)
    .in("id", [...new Set(entries.map((e) => e.session_version_id))])
    .returns<SessionVersion[]>();
  if (error) throw new Error("No se pudieron consultar las sesiones.");
  const sessions = new Map(data.map((s) => [s.id, s]));
  return {
    program,
    entries: entries
      .sort((a, b) => a.position - b.position)
      .flatMap((entry) => {
        const session = sessions.get(entry.session_version_id);
        return session ? [{ ...entry, session }] : [];
      }),
  };
}
