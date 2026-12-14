import { WorkoutDetailPage } from "@/components/workout-pages";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string; workout: string }>;
}) {
  const { id, workout } = await params;
  return <WorkoutDetailPage clientId={id} id={workout} />;
}
