"use client";

import { LocaleLink as Link, msg, useBarePathname, useT } from "@/features/locale";
import { cn } from "@/lib/cn";

import { ABOUT_PATH, PRESS_PATH, SECTION_LABELS, sectionPath } from "../constants";
import type { PostSection } from "../types";

type TabId = PostSection | "bao-chi";

interface TabItem {
  id: TabId;
  href: string;
  label: string;
}

const TABS: readonly TabItem[] = [
  { id: "thanh-tuu", href: sectionPath("thanh-tuu"), label: SECTION_LABELS["thanh-tuu"] },
  { id: "bao-chi", href: PRESS_PATH, label: msg("Báo chí & Truyền hình") },
  { id: "tin-tuc", href: sectionPath("tin-tuc"), label: SECTION_LABELS["tin-tuc"] },
];

function activeTab(pathname: string): TabId {
  if (pathname.startsWith(`${ABOUT_PATH}/tin-tuc`)) {
    return "tin-tuc";
  }
  if (pathname.startsWith(PRESS_PATH)) {
    return "bao-chi";
  }
  return "thanh-tuu";
}

export function SectionTabs() {
  const t = useT();
  const pathname = useBarePathname();
  const active = activeTab(pathname);

  return (
    <nav aria-label={t("Về ESG Report Online")} className="border-b border-border">
      <ul className="grid grid-cols-3">
        {TABS.map((tab) => {
          const isActive = tab.id === active;
          return (
            <li key={tab.id} className="text-center">
              <Link
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "-mb-px inline-block border-b-[3px] px-2 py-3 text-sm font-bold leading-tight transition-colors sm:min-w-32 sm:px-4 sm:text-lg",
                  isActive
                    ? "border-primary-800 text-primary-800"
                    : "border-transparent text-muted hover:text-primary-800",
                )}
              >
                {t(tab.label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
