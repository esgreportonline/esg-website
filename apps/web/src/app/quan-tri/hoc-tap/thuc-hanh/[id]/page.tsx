import { PracticeReviewPage } from "@/features/learning-admin/components/practice-review-page";

export default async function PracticeReviewRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PracticeReviewPage key={id} id={encodeURIComponent(id)} />;
}
