import type { Metadata } from "next";

import { getT } from "@/features/locale/server";
import { CatalogView } from "@/features/learning";
import { NO_INDEX } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Chứng chỉ ESG cho cá nhân"), robots: NO_INDEX };
}

export default function PersonalCertificatePage() {
  return <CatalogView />;
}
