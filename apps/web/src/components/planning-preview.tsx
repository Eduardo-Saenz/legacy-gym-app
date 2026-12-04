import {
  duration,
  videoEmbed,
  type Exercise,
  type Session,
} from "@/modules/planning/model";

export function ExerciseCard({ exercise }: { exercise: Exercise }) {
  const video = videoEmbed(exercise.videoUrl);
  return (
    <div className="grid gap-2">
      {exercise.description && <p>{exercise.description}</p>}
      <p>
        <strong>Material:</strong> {exercise.equipment || "Sin material"}
      </p>
      <p className="whitespace-pre-wrap">
        <strong>Técnica:</strong> {exercise.technique}
      </p>
      {video ? (
        <>
          <iframe
            className="aspect-video w-full max-w-md"
            title={"Video de " + exercise.name}
            src={video}
            loading="lazy"
            referrerPolicy="no-referrer"
            allowFullScreen
          />
          <a
            href={exercise.videoUrl!}
            target="_blank"
            rel="noopener noreferrer"
          >
            Abrir video si el reproductor no está disponible
          </a>
        </>
      ) : (
        <p>Video no disponible.</p>
      )}
    </div>
  );
}

const time = (seconds: number) =>
  Math.floor(seconds / 60) + " min " + (seconds % 60) + " s";
export function SessionPreview({ session }: { session: Session }) {
  const times = duration(session);
  const equipment = [
    ...new Set(
      session.blocks.flatMap((b) =>
        b.items.map((i) => i.exercise?.equipment).filter(Boolean),
      ),
    ),
  ];
  return (
    <div className="grid gap-4">
      <p>
        <strong>Objetivo:</strong> {session.objective}
      </p>
      <p>
        <strong>Material:</strong> {equipment.join(", ") || "Sin material"}
      </p>
      <p>
        Duración estimada total: {time(times.total)}. Intervalos programados:{" "}
        {time(times.programmed)}. Estimación por repeticiones:{" "}
        {time(times.estimated)} (3 s por repetición).
      </p>
      {session.blocks.map((b, index) => (
        <section
          key={index}
          className="grid gap-2 rounded border border-slate-700 p-3"
        >
          <h3 className="font-semibold">
            {index + 1}. {b.name}{" "}
            {b.kind === "circuit" && "· Circuito de " + b.rounds + " rondas"}
          </h3>
          {b.notes && <p>{b.notes}</p>}
          <p>
            Descanso entre ejercicios: {b.exerciseRest} s
            {b.kind === "circuit" && " · Entre rondas: " + b.roundRest + " s"}
          </p>
          <ol className="grid list-decimal gap-2 pl-5">
            {b.items.map((i, j) => (
              <li key={j}>
                <details>
                  <summary>
                    {i.exercise?.name ?? "Ejercicio"} ·{" "}
                    {i.sets > 1 && i.sets + " × "}
                    {i.target} {i.mode === "reps" ? "reps" : "s"}
                    {i.load !== null && " · " + i.load + " kg"}
                    {i.distance !== null && " · " + i.distance + " m"}
                  </summary>
                  {i.sets > 1 && <p>Descanso entre series: {i.setRest} s</p>}
                  {i.notes && <p>{i.notes}</p>}
                  {i.exercise && <ExerciseCard exercise={i.exercise} />}
                </details>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
