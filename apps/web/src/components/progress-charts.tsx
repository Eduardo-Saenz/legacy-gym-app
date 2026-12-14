import type { EvolutionPoint } from "@/modules/progress/model";
const number = (value: number) =>
  new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 }).format(value);
export const displayDay = (day: string) =>
  new Intl.DateTimeFormat("es-MX", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(day + "T00:00:00Z"));
export function MeasurementChart({
  points,
  label,
  unit,
}: {
  points: EvolutionPoint[];
  label: string;
  unit: string;
}) {
  const id = "evolution-" + unit;
  if (points.length < 2)
    return <p>Añade otra medición para ver la evolución.</p>;
  const values = points.map((p) => p.value),
    minimum = Math.min(...values),
    maximum = Math.max(...values);
  const first = Date.parse(points[0].date),
    span = Date.parse(points.at(-1)!.date) - first;
  const coords = points.map((p) => ({
    x: 60 + (span ? (Date.parse(p.date) - first) / span : 0.5) * 460,
    y:
      140 -
      (maximum === minimum ? 0.5 : (p.value - minimum) / (maximum - minimum)) *
        100,
  }));
  return (
    <figure>
      <svg
        viewBox="0 0 580 190"
        role="img"
        aria-labelledby={id + "-title"}
        aria-describedby={id + "-desc"}
        className="w-full max-w-2xl"
      >
        <title id={id + "-title"}>{"Evolución de " + label}</title>
        <desc id={id + "-desc"}>
          {points.length} mediciones entre {displayDay(points[0].date)} y{" "}
          {displayDay(points.at(-1)!.date)}. Valores y fechas disponibles en la
          tabla.
        </desc>
        <path d="M60 30V150H530" stroke="currentColor" fill="none" />
        <text x="52" y="38" textAnchor="end" fill="currentColor" fontSize="12">
          {number(maximum)}
        </text>
        <text x="52" y="145" textAnchor="end" fill="currentColor" fontSize="12">
          {number(minimum)}
        </text>
        <polyline
          points={coords.map((p) => `${p.x},${p.y}`).join(" ")}
          stroke="#7dd3fc"
          strokeWidth="3"
          fill="none"
        />
        {coords.map((p, i) => (
          <circle key={points[i].id} cx={p.x} cy={p.y} r="4" fill="#7dd3fc">
            <title>
              {displayDay(points[i].date)}: {number(points[i].value)} {unit}
            </title>
          </circle>
        ))}
        <text x="60" y="177" fill="currentColor" fontSize="12">
          {displayDay(points[0].date)}
        </text>
        <text
          x="530"
          y="177"
          textAnchor="end"
          fill="currentColor"
          fontSize="12"
        >
          {displayDay(points.at(-1)!.date)}
        </text>
      </svg>
      <figcaption className="text-sm text-slate-300">
        Valores en {unit}. El eje vertical se ajusta al rango de las mediciones.
      </figcaption>
    </figure>
  );
}
export function WeeklyChart({
  weeks,
}: {
  weeks: { start: string; count: number }[];
}) {
  const maximum = Math.max(1, ...weeks.map((w) => w.count));
  return (
    <ol
      aria-label="Frecuencia semanal de entrenamientos"
      className="grid gap-3"
    >
      {weeks.map((w, i) => (
        <li key={w.start} className="grid gap-1">
          <div className="flex justify-between gap-3">
            <span>
              Semana del {displayDay(w.start)}
              {i === weeks.length - 1 ? " · en curso" : ""}
            </span>
            <strong>
              {w.count} {w.count === 1 ? "sesión" : "sesiones"}
            </strong>
          </div>
          <div aria-hidden="true" className="h-3 rounded bg-slate-800">
            <div
              className="h-3 rounded bg-sky-300"
              style={{ width: (w.count / maximum) * 100 + "%" }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}
