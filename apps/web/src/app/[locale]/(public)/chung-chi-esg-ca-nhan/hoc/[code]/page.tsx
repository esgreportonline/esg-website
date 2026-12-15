import type { Metadata } from "next";

import { getT } from "@/features/locale/server";
import { AssetView } from "@/features/learning";
import { NO_INDEX } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Học liệu"), robots: NO_INDEX };
}

export const dynamic = "force-dynamic";

export default async function LearningAssetPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <AssetView key={code} code={decodeURIComponent(code)} />;
}
