import { expect, test } from "vitest";
import {
  duration,
  newItem,
  prescription,
  validateSession,
  videoEmbed,
  type Session,
  type Exercise,
} from "./model";
const session: Session = {
  schemaVersion: 1,
  objective: "Resistencia ficticia",
  blocks: [
    {
      kind: "circuit",
      name: "Circuito",
      notes: "",
      rounds: 3,
      exerciseRest: 10,
      roundRest: 60,
      items: [
        {
          exerciseId: "70000000-0000-0000-0000-000000000001",
          mode: "seconds",
          target: 30,
          sets: 1,
          setRest: 0,
          load: null,
          distance: null,
          notes: "",
        },
        {
          exerciseId: "70000000-0000-0000-0000-000000000002",
          mode: "reps",
          target: 10,
          sets: 1,
          setRest: 0,
          load: null,
          distance: null,
          notes: "",
        },
      ],
    },
  ],
};
test("valida circuitos y rechaza series, campos de autoría y valores fuera de rango", () => {
  expect(validateSession(session)).toBeNull();
  const invalid = structuredClone(session);
  invalid.blocks[0].items[0].sets = 2;
  expect(validateSession(invalid)).toMatch(/series/);
  expect(validateSession({ ...session, author: "untrusted" })).toMatch(
    /Formato/,
  );
  invalid.blocks[0].items[0].sets = 1;
  invalid.blocks[0].rounds = 31;
  expect(validateSession(invalid)).toMatch(/rondas/);
});

test("las referencias existentes usan las métricas y descripciones del origen persistido", () => {
  const preserved: Exercise = {
    name: "Ejercicio original",
    description: "Descripción original",
    technique: "Técnica original",
    equipment: "Material original",
    category: "cardio",
    metrics: ["seconds"],
    videoUrl: "https://vimeo.com/12345",
  };
  const current: Exercise = {
    ...preserved,
    name: "Ejercicio actualizado",
    description: "Descripción actualizada",
    technique: "Técnica actualizada",
    equipment: "Material actualizado",
    metrics: ["reps", "load"],
    videoUrl: null,
  };
  const source = structuredClone(session);
  const id = source.blocks[0].items[0].exerciseId;
  source.blocks[0].items[0].exercise = preserved;
  const before = structuredClone(source);
  // The persisted draft and copied version have the same lookup semantics.
  for (const origin of [source, structuredClone(source)]) {
    const added = newItem(id, current, origin);
    expect(added.mode).toBe("seconds");
    expect(added.exercise).toEqual(preserved);
    const edited = structuredClone(origin);
    edited.blocks[0].items = []; // Remove all occurrences, then reselect.
    edited.blocks[0].items.push(newItem(id, current, origin));
    expect(edited.blocks[0].items[0]).toEqual(added);
    expect(
      newItem(id, { ...current, metrics: ["seconds"] }, origin).exercise,
    ).toEqual(preserved);
  }
  expect(source).toEqual(before);
  expect(newItem(id, current).exercise).toEqual(current);
  expect(newItem(id, current).mode).toBe("reps");
  expect(
    newItem("70000000-0000-0000-0000-000000000003", current, source).exercise,
  ).toEqual(current);
});
test("calcula rondas, descansos y estimación por repeticiones por separado", () => {
  expect(duration(session)).toEqual({
    programmed: 240,
    estimated: 90,
    total: 330,
  });
});
test("la prescripción excluye snapshots enviados desde el navegador", () => {
  const withSnapshot = structuredClone(session);
  withSnapshot.blocks[0].items[0].exercise = {
    name: "Ficticio",
    description: "",
    technique: "Técnica",
    equipment: "",
    category: "cardio",
    metrics: ["seconds"],
    videoUrl: null,
  };
  expect(validateSession(withSnapshot)).toMatch(/selecciona/);
  expect(prescription(withSnapshot)).toEqual(session);
});
test("solo permite reproductores de proveedores y formatos conocidos", () => {
  expect(videoEmbed("https://youtu.be/abcdefghijk")).toBe(
    "https://www.youtube-nocookie.com/embed/abcdefghijk",
  );
  expect(videoEmbed("https://vimeo.com/12345")).toBe(
    "https://player.vimeo.com/video/12345",
  );
  expect(videoEmbed("javascript:alert(1)")).toBeNull();
  expect(videoEmbed("https://youtu.be/abcdefghijk?next=evil")).toBeNull();
});
