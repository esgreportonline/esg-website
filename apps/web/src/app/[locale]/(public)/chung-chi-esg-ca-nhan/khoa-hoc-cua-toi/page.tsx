import type { Metadata } from "next";

import { getT } from "@/features/locale/server";
import { MyCoursesView } from "@/features/learning";
import { NO_INDEX } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Khóa học của tôi"), robots: NO_INDEX };
}

export const dynamic = "force-dynamic";

export default function MyCoursesPage() {
  return <MyCoursesView />;
}
