import { expect, test } from "vitest";
import {
  duration,
  prescription,
  validateSession,
  videoEmbed,
  type Session,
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
