"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { saveTemplate, publishProgram } from "@/modules/planning/actions";
import {
  blankSession,
  newBlock,
  newItem,
  prescription,
  validateSession,
  type Block,
  type Entry,
  type Item,
} from "@/modules/planning/model";
import type {
  CatalogExercise,
  SessionVersion,
  Template,
} from "@/modules/planning/records";
import { SessionPreview } from "./planning-preview";

function useUnsaved(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const unload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    const click = (e: MouseEvent) => {
      const link =
        e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (
        link &&
        link.getAttribute("target") !== "_blank" &&
        !window.confirm("Hay cambios sin guardar. ¿Salir del editor?")
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);
}

function move<T>(items: T[], index: number, delta: number) {
  const copy = [...items];
  [copy[index], copy[index + delta]] = [copy[index + delta], copy[index]];
  return copy;
}
function Order({
  index,
  count,
  label,
  shift,
  remove,
}: {
  index: number;
  count: number;
  label: string;
  shift: (n: number) => void;
  remove: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        className="secondary-button"
        disabled={!index}
        onClick={() => shift(-1)}
        aria-label={"Subir " + label}
      >
        Subir
      </button>
      <button
        type="button"
        className="secondary-button"
        disabled={index === count - 1}
        onClick={() => shift(1)}
        aria-label={"Bajar " + label}
      >
        Bajar
      </button>
      <button
        type="button"
        className="secondary-button"
        onClick={remove}
        aria-label={"Quitar " + label}
      >
        Quitar
      </button>
    </div>
  );
}
function Numeric({
  label,
  value,
  min,
  max,
  change,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  change: (value: number) => void;
}) {
  return (
    <label>
      {label}{" "}
      <input
        type="number"
        required
        min={min}
        max={max}
        value={Number.isNaN(value) ? "" : value}
        onChange={(e) => change(e.currentTarget.valueAsNumber)}
      />
    </label>
  );
}

export function SessionEditor({
  member,
  catalog,
  template,
  copy,
  returnTo,
}: {
  member: string;
  catalog: CatalogExercise[];
  template?: Template;
  copy?: SessionVersion;
  returnTo?: string;
}) {
  const router = useRouter();
  const source = template?.draft ?? copy?.content;
  const [name, setName] = useState(
    template?.name ?? (copy ? (copy.name + " · copia").slice(0, 120) : ""),
  );
  const [session, setSession] = useState(
    template?.draft ?? copy?.content ?? blankSession,
  );
  const [query, setQuery] = useState("");
  const [preview, setPreview] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [result, submit, pending] = useActionState(
    async (state: Awaited<ReturnType<typeof saveTemplate>>, form: FormData) => {
      const result = await saveTemplate(state, form);
      if ("saved" in result && typeof result.saved === "string") {
        setDirty(false);
        router.push(
          returnTo ?? "/coach/planificacion/plantillas/" + result.saved,
        );
        router.refresh();
      }
      return result;
    },
    {},
  );
  useUnsaved(dirty && !pending);
  const update = (blocks: Block[]) => {
    setDirty(true);
    setSession({ ...session, blocks });
  };
  const edit = (index: number, block: Block) =>
    update(session.blocks.map((b, i) => (i === index ? block : b)));
  const filtered = catalog.filter(
    (e) =>
      !e.archived &&
      e.name
        .toLocaleLowerCase("es-MX")
        .includes(query.toLocaleLowerCase("es-MX")),
  );
  function previewSession() {
    const error = validateSession(prescription(session));
    setLocalError(error);
    setPreview(!error);
  }
  return (
    <form
      action={submit}
      className="grid gap-4"
      onChange={() => {
        setDirty(true);
        setPreview(false);
        setLocalError(null);
      }}
    >
      <input type="hidden" name="membership" value={member} />
      <input type="hidden" name="id" value={template?.id ?? ""} />
      <input type="hidden" name="revision" value={template?.revision ?? ""} />
      <input type="hidden" name="copy" value={copy?.id ?? ""} />
      <input
        type="hidden"
        name="document"
        value={JSON.stringify(prescription(session))}
      />
      <label>
        Nombre de la plantilla{" "}
        <input
          required
          name="name"
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        Objetivo{" "}
        <textarea
          required
          maxLength={1000}
          value={session.objective}
          onChange={(e) =>
            setSession({ ...session, objective: e.target.value })
          }
        />
      </label>
      <label>
        Buscar ejercicios para el editor{" "}
        <input value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      {session.blocks.map((block, index) => {
        const circuit = block.kind === "circuit";
        const editItem = (j: number, item: Item) =>
          edit(index, {
            ...block,
            items: block.items.map((i, k) => (j === k ? item : i)),
          });
        return (
          <fieldset
            key={index}
            className="grid gap-3 rounded border border-slate-700 p-3"
          >
            <legend>Bloque {index + 1}</legend>
            <Order
              label={"bloque " + (index + 1)}
              index={index}
              count={session.blocks.length}
              shift={(n) => update(move(session.blocks, index, n))}
              remove={() =>
                update(session.blocks.filter((_, i) => i !== index))
              }
            />
            <label>
              Nombre del bloque{" "}
              <input
                required
                maxLength={120}
                value={block.name}
                onChange={(e) =>
                  edit(index, { ...block, name: e.target.value })
                }
              />
            </label>
            <label>
              Tipo de bloque{" "}
              <select
                value={block.kind}
                onChange={(e) =>
                  edit(index, {
                    ...block,
                    kind: e.target.value === "circuit" ? "circuit" : "standard",
                    rounds: 1,
                    roundRest: 0,
                    items: block.items.map((i) => ({
                      ...i,
                      sets: 1,
                      setRest: 0,
                    })),
                  })
                }
              >
                <option value="standard">Convencional</option>
                <option value="circuit">Circuito</option>
              </select>
            </label>
            <label>
              Instrucciones del bloque{" "}
              <textarea
                maxLength={1000}
                value={block.notes}
                onChange={(e) =>
                  edit(index, { ...block, notes: e.target.value })
                }
              />
            </label>
            {circuit && (
              <>
                <Numeric
                  label="Rondas"
                  value={block.rounds}
                  min={1}
                  max={30}
                  change={(rounds) => edit(index, { ...block, rounds })}
                />
                <Numeric
                  label="Descanso entre rondas (s)"
                  value={block.roundRest}
                  min={0}
                  max={3600}
                  change={(roundRest) => edit(index, { ...block, roundRest })}
                />
              </>
            )}
            <Numeric
              label="Descanso entre ejercicios (s)"
              value={block.exerciseRest}
              min={0}
              max={3600}
              change={(exerciseRest) => edit(index, { ...block, exerciseRest })}
            />
            {block.items.map((item, j) => {
              const metrics = item.exercise?.metrics ?? [];
              return (
                <fieldset
                  key={j}
                  className="grid gap-2 border-t border-slate-700 p-2"
                >
                  <legend>Ejercicio {j + 1}</legend>
                  <Order
                    label={"ejercicio " + (j + 1)}
                    index={j}
                    count={block.items.length}
                    shift={(n) =>
                      edit(index, { ...block, items: move(block.items, j, n) })
                    }
                    remove={() =>
                      edit(index, {
                        ...block,
                        items: block.items.filter((_, k) => k !== j),
                      })
                    }
                  />
                  <label>
                    Ejercicio del catálogo{" "}
                    <select
                      value={item.exerciseId}
                      onChange={(e) => {
                        const selected = catalog.find(
                          (x) => x.id === e.target.value,
                        );
                        if (selected)
                          editItem(
                            j,
                            newItem(
                              selected.id,
                              { ...selected, videoUrl: selected.video_url },
                              source,
                            ),
                          );
                      }}
                    >
                      <option value={item.exerciseId}>
                        {item.exercise?.name}
                      </option>
                      {filtered
                        .filter((e) => e.id !== item.exerciseId)
                        .map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Métrica principal{" "}
                    <select
                      value={item.mode}
                      onChange={(e) =>
                        editItem(j, {
                          ...item,
                          mode: e.target.value === "reps" ? "reps" : "seconds",
                          target: 1,
                        })
                      }
                    >
                      {metrics.includes("reps") && (
                        <option value="reps">Repeticiones</option>
                      )}
                      {metrics.includes("seconds") && (
                        <option value="seconds">Duración (s)</option>
                      )}
                    </select>
                  </label>
                  <Numeric
                    label={
                      item.mode === "reps" ? "Repeticiones" : "Duración (s)"
                    }
                    value={item.target}
                    min={1}
                    max={item.mode === "reps" ? 500 : 14400}
                    change={(target) => editItem(j, { ...item, target })}
                  />
                  {!circuit && metrics.includes("sets") && (
                    <Numeric
                      label="Series"
                      value={item.sets}
                      min={1}
                      max={30}
                      change={(sets) =>
                        editItem(j, {
                          ...item,
                          sets,
                          setRest: sets === 1 ? 0 : item.setRest,
                        })
                      }
                    />
                  )}
                  {!circuit && item.sets > 1 && metrics.includes("rest") && (
                    <Numeric
                      label="Descanso entre series (s)"
                      value={item.setRest}
                      min={0}
                      max={3600}
                      change={(setRest) => editItem(j, { ...item, setRest })}
                    />
                  )}
                  {metrics.includes("load") && (
                    <label>
                      Carga (kg){" "}
                      <input
                        type="number"
                        min={0}
                        max={1000}
                        step="any"
                        value={item.load ?? ""}
                        onChange={(e) =>
                          editItem(j, {
                            ...item,
                            load: e.target.value
                              ? e.target.valueAsNumber
                              : null,
                          })
                        }
                      />
                    </label>
                  )}
                  {metrics.includes("distance") && (
                    <label>
                      Distancia (m){" "}
                      <input
                        type="number"
                        min={1}
                        max={1000000}
                        step="any"
                        value={item.distance ?? ""}
                        onChange={(e) =>
                          editItem(j, {
                            ...item,
                            distance: e.target.value
                              ? e.target.valueAsNumber
                              : null,
                          })
                        }
                      />
                    </label>
                  )}
                  <label>
                    Instrucciones del ejercicio{" "}
                    <textarea
                      maxLength={1000}
                      value={item.notes}
                      onChange={(e) =>
                        editItem(j, { ...item, notes: e.target.value })
                      }
                    />
                  </label>
                </fieldset>
              );
            })}
            <label>
              Añadir ejercicio{" "}
              <select
                aria-label="Añadir ejercicio"
                disabled={block.items.length >= 16}
                value=""
                onChange={(e) => {
                  const selected = catalog.find((x) => x.id === e.target.value);
                  if (selected)
                    edit(index, {
                      ...block,
                      items: [
                        ...block.items,
                        newItem(
                          selected.id,
                          { ...selected, videoUrl: selected.video_url },
                          source,
                        ),
                      ],
                    });
                }}
              >
                <option value="">Selecciona un ejercicio</option>
                {filtered.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </label>
          </fieldset>
        );
      })}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="secondary-button"
          disabled={session.blocks.length >= 12}
          onClick={() => update([...session.blocks, newBlock()])}
        >
          Añadir bloque
        </button>
        <button
          type="button"
          className="secondary-button"
          onClick={previewSession}
        >
          Vista previa
        </button>
      </div>
      {preview && <SessionPreview session={session} />}
      {(localError || result.error) && (
        <p role="alert">{localError || result.error}</p>
      )}
      {result.message && <p role="status">{result.message}</p>}
      <div className="flex flex-wrap gap-2">
        <button
          className="secondary-button"
          disabled={pending}
          name="publish"
          value="no"
        >
          Guardar borrador
        </button>
        <button
          className="primary-button"
          disabled={pending}
          name="publish"
          value="yes"
        >
          Publicar versión
        </button>
      </div>
    </form>
  );
}

export function ProgramEditor({
  member,
  sessions,
  initial,
  client,
}: {
  member: string;
  sessions: SessionVersion[];
  client?: string;
  initial?: {
    id?: string;
    version?: number;
    name: string;
    frequency: number;
    entries: Entry[];
  };
}) {
  const [entries, setEntries] = useState<Entry[]>(initial?.entries ?? []);
  const [dirty, setDirty] = useState(false);
  const [state, submit, pending] = useActionState(publishProgram, {});
  useUnsaved(dirty && !pending);
  const change = (value: Entry[]) => {
    setEntries(value);
    setDirty(true);
  };
  return (
    <form
      action={submit}
      className="grid gap-4"
      onChange={() => setDirty(true)}
    >
      <input type="hidden" name="membership" value={member} />
      <input type="hidden" name="id" value={initial?.id ?? ""} />
      <input type="hidden" name="revision" value={initial?.version ?? ""} />
      <input type="hidden" name="client" value={client ?? ""} />
      <input type="hidden" name="entries" value={JSON.stringify(entries)} />
      <label>
        Nombre del programa{" "}
        <input
          name="name"
          required
          maxLength={120}
          defaultValue={initial?.name}
        />
      </label>
      <label>
        Frecuencia recomendada por semana{" "}
        <input
          name="frequency"
          type="number"
          min={1}
          max={7}
          required
          defaultValue={initial?.frequency ?? 3}
        />
      </label>
      {entries.map((entry, index) => (
        <fieldset
          key={index}
          className="grid gap-2 rounded border border-slate-700 p-3"
        >
          <legend>Sesión {index + 1}</legend>
          <label>
            Versión de sesión{" "}
            <select
              value={entry.sessionVersionId}
              onChange={(e) =>
                change(
                  entries.map((v, i) =>
                    i === index
                      ? { ...v, sessionVersionId: e.target.value }
                      : v,
                  ),
                )
              }
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · v{s.version}
                </option>
              ))}
            </select>
          </label>
          <label>
            Fecha sugerida{" "}
            <input
              type="date"
              min="1900-01-01"
              max="2199-12-31"
              value={entry.suggestedOn ?? ""}
              onChange={(e) =>
                change(
                  entries.map((v, i) =>
                    i === index
                      ? { ...v, suggestedOn: e.target.value || null }
                      : v,
                  ),
                )
              }
            />
          </label>
          <Order
            label={"sesión " + (index + 1)}
            index={index}
            count={entries.length}
            shift={(n) => change(move(entries, index, n))}
            remove={() => change(entries.filter((_, i) => i !== index))}
          />
        </fieldset>
      ))}
      <button
        type="button"
        className="secondary-button"
        disabled={!sessions.length || entries.length >= 52}
        onClick={() =>
          change([
            ...entries,
            { sessionVersionId: sessions[0].id, suggestedOn: null },
          ])
        }
      >
        Añadir sesión
      </button>
      {state.error && <p role="alert">{state.error}</p>}
      <button className="primary-button" disabled={pending || !entries.length}>
        Publicar programa
      </button>
    </form>
  );
}
