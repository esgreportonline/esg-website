import type { Metadata } from "next";

import { InviteFeedbackForm } from "@/features/contact";
import { getT } from "@/features/locale/server";
import { NO_INDEX } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("Góp ý về trải nghiệm sử dụng"),
    robots: NO_INDEX,
  };
}

export const dynamic = "force-dynamic";

interface FeedbackPageProps {
  searchParams: Promise<{ token?: string | string[] }>;
}

export default async function FeedbackPage({ searchParams }: FeedbackPageProps) {
  const { token } = await searchParams;
  const value = Array.isArray(token) ? token[0] : token;
  return <InviteFeedbackForm token={value ?? ""} />;
}
