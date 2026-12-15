import { ReleaseDetailPage } from "@/features/learning-admin/components/release-detail-page";

export default async function LearningReleaseRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ReleaseDetailPage key={id} id={encodeURIComponent(id)} />;
}
