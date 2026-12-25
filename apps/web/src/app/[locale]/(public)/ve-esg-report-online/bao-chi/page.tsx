import type { Metadata } from "next";

import { PRESS_PATH, PressView, getPress } from "@/features/about";
import { getLocale, getT } from "@/features/locale/server";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return pageMetadata({
    title: t("Báo chí và truyền hình"),
    description: t(
      "Các phỏng vấn truyền hình và bài viết trên báo chí về ESG Report Online, nền tảng hỗ trợ doanh nghiệp Việt Nam lập báo cáo ESG.",
    ),
    path: PRESS_PATH,
    locale: await getLocale(),
  });
}

export const dynamic = "force-dynamic";

export default async function PressPage() {
  const press = await getPress(await getLocale());
  return <PressView press={press} />;
}
