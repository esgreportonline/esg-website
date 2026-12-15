import type { Metadata } from "next";

import { getT } from "@/features/locale/server";
import { VerifyView } from "@/features/learning";
import { NO_INDEX } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Xác minh chứng nhận"), robots: NO_INDEX };
}

export const dynamic = "force-dynamic";

export default async function VerifyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <VerifyView credentialId={id} />;
}
