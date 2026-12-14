import { WorkoutDetailPage } from "@/components/workout-pages";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <WorkoutDetailPage id={id} />;
}
