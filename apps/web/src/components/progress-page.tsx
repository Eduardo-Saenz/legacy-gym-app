import Link from "next/link";
import { Portal, Panel } from "./portal";
import { MeasurementChart, WeeklyChart, displayDay } from "./progress-charts";
import { clientProgress } from "@/modules/progress/use-case";
import type { EvolutionPoint } from "@/modules/progress/model";
function Evolution({
  points,
  title,
  unit,
}: {
  points: EvolutionPoint[];
  title: string;
  unit: string;
}) {
  const latest = points.at(-1);
  const number = (n: number) =>
    new Intl.NumberFormat("es-MX", {
      maximumFractionDigits: 2,
      signDisplay: "exceptZero",
    }).format(n);
  return (
    <Panel title={title}>
      {latest ? (
        <>
          <p>
            Último registro:{" "}
            <strong>
              {latest.value} {unit}
            </strong>{" "}
            · {displayDay(latest.date)}
          </p>
          {points.length > 1 && (
            <p>
              Cambio desde el primer registro:{" "}
              {number(latest.value - points[0].value)} {unit}
            </p>
          )}
          <MeasurementChart
            points={points}
            label={title.toLocaleLowerCase("es-MX")}
            unit={unit}
          />
          <details>
            <summary>Ver valores de {title.toLocaleLowerCase("es-MX")}</summary>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <caption>Mediciones con su última corrección aplicada</caption>
                <thead>
                  <tr>
                    <th scope="col">Fecha de medición</th>
                    <th scope="col">Valor ({unit})</th>
                  </tr>
                </thead>
                <tbody>
                  {[...points].reverse().map((p) => (
                    <tr key={p.id}>
                      <td>{displayDay(p.date)}</td>
                      <td>{p.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      ) : (
        <p>Todavía no hay registros de {title.toLocaleLowerCase("es-MX")}.</p>
      )}
    </Panel>
  );
}
export async function ProgressPage({ clientId }: { clientId?: string }) {
  const { data, prefix, title } = await clientProgress(clientId);
  return (
    <Portal title={title} back={prefix}>
      <p>
        Resumen del historial registrado. Las semanas comienzan el lunes y se
        calculan con la hora de Ciudad de México.
      </p>
      {data.workouts ? (
        <>
          <Panel title="Entrenamientos completados">
            <dl className="grid gap-4 sm:grid-cols-3">
              {[
                ["Total histórico", data.workouts.total],
                ["Esta semana", data.workouts.weeks.at(-1)!.count],
                ["Semana anterior", data.workouts.weeks.at(-2)!.count],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd className="text-3xl font-bold">{value}</dd>
                </div>
              ))}
            </dl>
            <p>
              Solo se cuentan sesiones finalizadas. Las correcciones no añaden
              sesiones.
            </p>
            <Link href={prefix + "/entrenamientos"}>Ver entrenamientos</Link>
          </Panel>
          <Panel title="Frecuencia semanal">
            <p>Últimas 8 semanas, incluida la semana en curso.</p>
            <WeeklyChart weeks={data.workouts.weeks} />
          </Panel>
        </>
      ) : (
        <Panel title="Entrenamientos sin autorización">
          <p>
            El cliente debe conceder permiso para consultar sus entrenamientos y
            revisiones.
          </p>
        </Panel>
      )}
      {data.measurements ? (
        <>
          <Evolution points={data.measurements.weight} title="Peso" unit="kg" />
          <Evolution
            points={data.measurements.height}
            title="Estatura"
            unit="cm"
          />
          <Link href={prefix}>Ver o registrar mediciones</Link>
        </>
      ) : (
        <Panel title="Mediciones sin autorización">
          <p>
            El cliente debe conceder permiso para consultar su historial de
            mediciones y revisiones.
          </p>
        </Panel>
      )}
    </Portal>
  );
}
