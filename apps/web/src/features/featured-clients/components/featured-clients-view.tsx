"use client";

import type { FeaturedClientTab } from "@esg/shared";
import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";

import { useT } from "@/features/locale";
import { cn } from "@/lib/cn";

export function FeaturedClientsView({ tabs }: { tabs: readonly FeaturedClientTab[] }) {
  const t = useT();
  const baseId = useId();
  const [activeId, setActiveId] = useState(tabs[0]?.id ?? "");
  const listRef = useRef<HTMLDivElement>(null);
  const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0];

  useEffect(() => {
    const selected = listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    selected?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeId]);

  if (active === undefined) {
    return null;
  }

  function select(index: number) {
    const target = tabs[(index + tabs.length) % tabs.length];
    if (target === undefined) {
      return;
    }
    setActiveId(target.id);
    listRef.current?.querySelector<HTMLElement>(`[data-tab-id="${target.id}"]`)?.focus();
  }

  function handleKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      select(index + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      select(index - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      select(0);
    } else if (event.key === "End") {
      event.preventDefault();
      select(tabs.length - 1);
    }
  }

  return (
    <section aria-labelledby={`${baseId}-title`} className="mb-6">
      <h2 id={`${baseId}-title`} className="text-center text-2xl font-bold text-primary-800 sm:text-3xl">
        {t("Khách hàng & đối tác tiêu biểu")}
      </h2>
      <div className="mt-5 overflow-hidden rounded-card border border-border bg-surface shadow-card">
        <div
          ref={listRef}
          role="tablist"
          aria-label={t("Khách hàng & đối tác tiêu biểu")}
          className="scrollbar-slim flex overflow-x-auto overflow-y-hidden border-b border-border"
        >
          {tabs.map((tab, index) => {
            const isActive = tab.id === active.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`${baseId}-tab-${tab.id}`}
                data-tab-id={tab.id}
                aria-selected={isActive}
                aria-controls={`${baseId}-panel`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => setActiveId(tab.id)}
                onKeyDown={(event) => handleKey(event, index)}
                className={cn(
                  "-mb-px shrink-0 whitespace-nowrap border-b-[3px] px-4 py-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-700 sm:px-5 sm:text-base",
                  isActive
                    ? "border-primary-800 text-primary-800"
                    : "border-transparent text-muted hover:text-primary-800",
                )}
              >
                {tab.name}
              </button>
            );
          })}
        </div>
        <div
          role="tabpanel"
          id={`${baseId}-panel`}
          aria-labelledby={`${baseId}-tab-${active.id}`}
          className="flex flex-wrap justify-center gap-x-4 gap-y-4 px-4 py-6 sm:px-6"
        >
          {active.logos.map((logo) => (
            <div
              key={logo.id}
              className="flex h-16 w-[calc((100%-1.1rem)/2)] items-center justify-center sm:h-20 sm:w-[calc((100%-3.1rem)/4)] lg:w-[calc((100%-5.1rem)/6)] xl:w-[calc((100%-7.1rem)/8)]"
            >
              <img
                src={logo.logoUrl}
                alt={logo.name}
                loading="lazy"
                className="max-h-full max-w-full object-contain"
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
