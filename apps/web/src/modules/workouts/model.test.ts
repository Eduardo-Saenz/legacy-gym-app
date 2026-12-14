import { expect, test } from "vitest";
import { validateResult, type WorkoutResult, emptySet } from "./model";
import type { Session } from "@/modules/planning/model";
const prescription: Session = {
  schemaVersion: 1,
  objective: "Ficticio",
  blocks: [
    {
      kind: "standard",
      name: "Fuerza",
      notes: "",
      rounds: 1,
      exerciseRest: 0,
      roundRest: 0,
      items: [
        {
          exerciseId: "70000000-0000-0000-0000-000000000001",
          mode: "reps",
          target: 10,
          sets: 1,
          setRest: 0,
          load: null,
          distance: null,
          notes: "",
          exercise: {
            name: "Ficticio",
            description: "",
            technique: "Técnica",
            equipment: "",
            category: "strength",
            metrics: ["reps", "load"],
            videoUrl: null,
          },
        },
      ],
    },
  ],
};
const result = (): WorkoutResult => ({
  notes: "",
  exercises: [{ block: 1, item: 1, skipped: false, sets: [emptySet()] }],
});
test("permite avance incompleto pero exige valores realizados al finalizar", () => {
  const draft = result();
  expect(validateResult(draft, prescription, false)).toBeNull();
  expect(validateResult(draft, prescription, true)).toMatch(/métricas/);
  draft.exercises[0].sets[0].reps = 8;
  draft.exercises[0].sets[0].load = 0;
  expect(validateResult(draft, prescription, true)).toBeNull();
});
test("permite omitir un ejercicio de manera explícita", () => {
  const draft = result();
  draft.exercises[0] = { block: 1, item: 1, skipped: true, sets: [] };
  expect(validateResult(draft, prescription, true)).toBeNull();
  draft.exercises[0].sets = [emptySet()];
  expect(validateResult(draft, prescription, false)).toMatch(/series/);
});
test("rechaza campos inyectados, cambios de ejercicio y métricas incompatibles", () => {
  const draft = result();
  expect(
    validateResult({ ...draft, author: "untrusted" }, prescription, false),
  ).toMatch(/válido/);
  draft.exercises[0].item = 2;
  expect(validateResult(draft, prescription, false)).toMatch(/coincidir/);
  draft.exercises[0].item = 1;
  draft.exercises[0].sets[0].distance = 100;
  expect(validateResult(draft, prescription, false)).toMatch(/métricas/);
  draft.exercises[0].sets[0].distance = null;
  draft.exercises[0].sets[0].load = Infinity;
  expect(validateResult(draft, prescription, false)).toMatch(/métricas/);
});
