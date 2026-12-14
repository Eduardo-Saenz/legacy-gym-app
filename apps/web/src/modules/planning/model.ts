export const metrics = [
  "sets",
  "reps",
  "load",
  "seconds",
  "distance",
  "rest",
] as const;
export type Metric = (typeof metrics)[number];
export const metricLabels: Record<Metric, string> = {
  sets: "Series",
  reps: "Repeticiones",
  load: "Carga",
  seconds: "Duración",
  distance: "Distancia",
  rest: "Descanso entre series",
};
export type Exercise = {
  name: string;
  description: string;
  technique: string;
  equipment: string;
  category: "strength" | "cardio" | "mobility";
  metrics: Metric[];
  videoUrl: string | null;
};
export type Item = {
  exerciseId: string;
  mode: "reps" | "seconds";
  target: number;
  sets: number;
  setRest: number;
  load: number | null;
  distance: number | null;
  notes: string;
  exercise?: Exercise;
};
export type Block = {
  kind: "standard" | "circuit";
  name: string;
  notes: string;
  rounds: number;
  exerciseRest: number;
  roundRest: number;
  items: Item[];
};
export type Session = { schemaVersion: 1; objective: string; blocks: Block[] };
export type Entry = { sessionVersionId: string; suggestedOn: string | null };

export const blankSession: Session = {
  schemaVersion: 1,
  objective: "",
  blocks: [],
};
export const newBlock = (): Block => ({
  kind: "standard",
  name: "",
  notes: "",
  rounds: 1,
  exerciseRest: 0,
  roundRest: 0,
  items: [],
});
export function newItem(
  exerciseId: string,
  catalogExercise: Exercise,
  source?: Session,
): Item {
  // Match freeze_planning_session: the persisted source wins over the catalog,
  // even after removing or replacing every occurrence in the current editor.
  const exercise =
    source?.blocks
      .flatMap((block) => block.items)
      .find((item) => item.exerciseId === exerciseId)?.exercise ??
    catalogExercise;
  return {
    exerciseId,
    exercise,
    mode: exercise.metrics.includes("reps") ? "reps" : "seconds",
    target: 1,
    sets: 1,
    setRest: 0,
    load: null,
    distance: null,
    notes: "",
  };
}
export function videoEmbed(url: string | null) {
  if (!url) return null;
  const yt =
    /^https:\/\/(?:www\.youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})$/.exec(
      url,
    );
  if (yt) return "https://www.youtube-nocookie.com/embed/" + yt[1];
  const vimeo = /^https:\/\/vimeo\.com\/([0-9]{1,15})$/.exec(url);
  return vimeo ? "https://player.vimeo.com/video/" + vimeo[1] : null;
}

function record(
  value: unknown,
  keys: string[],
): value is Record<string, unknown> {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}
const str = (value: unknown, max: number, required = false) =>
  typeof value === "string" &&
  [...value].length <= max &&
  (!required || value.trim().length > 0);
const num = (value: unknown, min: number, max: number, whole = true) =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= min &&
  value <= max &&
  (!whole || Number.isInteger(value));
const uuid = (value: unknown) =>
  typeof value === "string" &&
  /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);

export function validateSession(value: unknown): string | null {
  if (
    !record(value, ["schemaVersion", "objective", "blocks"]) ||
    value.schemaVersion !== 1
  )
    return "Formato de sesión no válido.";
  if (!str(value.objective, 1000, true))
    return "Escribe el objetivo de la sesión.";
  if (
    !Array.isArray(value.blocks) ||
    value.blocks.length < 1 ||
    value.blocks.length > 12
  )
    return "Añade de 1 a 12 bloques.";
  if (new TextEncoder().encode(JSON.stringify(value)).length > 60000)
    return "Reduce el tamaño de la sesión.";
  for (const [i, block] of value.blocks.entries()) {
    const label = "Bloque " + (i + 1) + ": ";
    if (
      !record(block, [
        "kind",
        "name",
        "notes",
        "rounds",
        "exerciseRest",
        "roundRest",
        "items",
      ]) ||
      !["standard", "circuit"].includes(String(block.kind))
    )
      return label + "tipo no válido.";
    const circuit = block.kind === "circuit";
    if (!str(block.name, 120, true) || !str(block.notes, 1000))
      return label + "revisa nombre e instrucciones.";
    if (
      !num(block.rounds, 1, circuit ? 30 : 1) ||
      !num(block.exerciseRest, 0, 3600) ||
      !num(block.roundRest, 0, circuit ? 3600 : 0)
    )
      return label + "revisa rondas y descansos.";
    if (
      !Array.isArray(block.items) ||
      block.items.length < 1 ||
      block.items.length > 16
    )
      return label + "añade de 1 a 16 ejercicios.";
    for (const [j, item] of block.items.entries()) {
      const field = label + "ejercicio " + (j + 1) + ": ";
      if (
        !record(item, [
          "exerciseId",
          "mode",
          "target",
          "sets",
          "setRest",
          "load",
          "distance",
          "notes",
        ]) ||
        !uuid(item.exerciseId)
      )
        return field + "selecciona un ejercicio.";
      if (
        (item.mode !== "reps" && item.mode !== "seconds") ||
        !num(item.target, 1, item.mode === "reps" ? 500 : 14400)
      )
        return field + "revisa el objetivo de repeticiones o duración.";
      if (
        !num(item.sets, 1, circuit ? 1 : 30) ||
        !num(item.setRest, 0, item.sets === 1 ? 0 : 3600)
      )
        return field + "revisa series y descanso.";
      if (
        (item.load !== null && !num(item.load, 0, 1000, false)) ||
        (item.distance !== null && !num(item.distance, 1, 1000000, false)) ||
        !str(item.notes, 1000)
      )
        return field + "revisa carga, distancia e instrucciones.";
    }
  }
  return null;
}

export function prescription(session: Session): Session {
  return {
    ...session,
    blocks: session.blocks.map((block) => ({
      ...block,
      items: block.items.map(
        ({
          exerciseId,
          mode,
          target,
          sets,
          setRest,
          load,
          distance,
          notes,
        }) => ({
          exerciseId,
          mode,
          target,
          sets,
          setRest,
          load,
          distance,
          notes,
        }),
      ),
    })),
  };
}

export function duration(session: Session) {
  let programmed = 0;
  let estimated = 0;
  for (const block of session.blocks) {
    programmed +=
      (block.items.length - 1) * block.exerciseRest * block.rounds +
      (block.rounds - 1) * block.roundRest;
    for (const item of block.items) {
      programmed += (item.sets - 1) * item.setRest * block.rounds;
      const work = item.target * item.sets * block.rounds;
      if (item.mode === "seconds") programmed += work;
      else estimated += work * 3;
    }
  }
  return { programmed, estimated, total: programmed + estimated };
}

export function recommended<T extends { position: number }>(entries: T[]) {
  return entries.reduce<T | undefined>(
    (first, entry) =>
      !first || entry.position < first.position ? entry : first,
    undefined,
  );
}
