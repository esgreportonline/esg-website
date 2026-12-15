import type { Metadata } from "next";

import { getT } from "@/features/locale/server";
import { ExamView } from "@/features/learning";
import { NO_INDEX } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Bài thi chứng chỉ ESG"), robots: NO_INDEX };
}

export const dynamic = "force-dynamic";

export default async function ExamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ExamView attemptId={id} />;
}
