import { ActionForm } from "./action-form";
import { saveExercise } from "@/modules/planning/actions";
import { metrics, metricLabels } from "@/modules/planning/model";
import type { CatalogExercise } from "@/modules/planning/records";
export function ExerciseForm({
  member,
  exercise,
}: {
  member: string;
  exercise?: CatalogExercise;
}) {
  return (
    <ActionForm action={saveExercise} label="Guardar ejercicio">
      <input type="hidden" name="membership" value={member} />
      <input type="hidden" name="id" value={exercise?.id ?? ""} />
      <input type="hidden" name="revision" value={exercise?.revision ?? ""} />
      <label>
        Nombre del ejercicio
        <input
          name="name"
          required
          maxLength={120}
          defaultValue={exercise?.name}
        />
      </label>
      <label>
        Descripción
        <textarea
          name="description"
          maxLength={2000}
          defaultValue={exercise?.description}
        />
      </label>
      <label>
        Técnica e instrucciones
        <textarea
          name="technique"
          required
          maxLength={4000}
          defaultValue={exercise?.technique}
        />
      </label>
      <label>
        Material
        <input
          name="equipment"
          maxLength={500}
          defaultValue={exercise?.equipment}
        />
      </label>
      <label>
        Categoría
        <select name="category" defaultValue={exercise?.category ?? "strength"}>
          <option value="strength">Fuerza</option>
          <option value="cardio">Cardio</option>
          <option value="mobility">Movilidad</option>
        </select>
      </label>
      <fieldset>
        <legend>
          Métricas compatibles (repeticiones o duración obligatoria)
        </legend>
        {metrics.map((m) => (
          <label key={m}>
            <input
              type="checkbox"
              name="metric"
              value={m}
              defaultChecked={
                exercise
                  ? exercise.metrics.includes(m)
                  : ["sets", "reps", "rest"].includes(m)
              }
            />
            {metricLabels[m]}
          </label>
        ))}
      </fieldset>
      <label>
        Video de YouTube o Vimeo (opcional)
        <input
          type="url"
          name="video"
          defaultValue={exercise?.video_url ?? ""}
        />
      </label>
      <label>
        <input
          type="checkbox"
          name="published"
          defaultChecked={exercise?.published}
        />
        Visible en la biblioteca de mis clientes activos
      </label>
      <label>
        <input
          type="checkbox"
          name="archived"
          defaultChecked={exercise?.archived}
        />
        Archivar ejercicio
      </label>
    </ActionForm>
  );
}
