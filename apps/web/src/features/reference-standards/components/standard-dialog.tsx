"use client";

import { ExternalLink } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ReferenceStandard } from "@esg/shared";

import { Modal } from "@/components/ui";
import { msg, useT } from "@/features/locale";
import { cn } from "@/lib/cn";

type TabId = "overview" | "scope" | "benefits" | "links";

const TABS: readonly { id: TabId; label: string }[] = [
  { id: "overview", label: msg("Tổng quan") },
  { id: "scope", label: msg("Phạm vi áp dụng") },
  { id: "benefits", label: msg("Lợi ích") },
  { id: "links", label: msg("Tài liệu tham khảo") },
];

interface Segment {
  bullets: boolean;
  lines: string[];
}

function toSegments(text: string): Segment[] {
  const segments: Segment[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line === "") {
      segments.push({ bullets: false, lines: [] });
      continue;
    }
    const isBullet = /^[-•]\s+/.test(line);
    const last = segments[segments.length - 1];
    if (last !== undefined && last.bullets === isBullet && last.lines.length > 0) {
      last.lines.push(isBullet ? line.replace(/^[-•]\s+/, "") : line);
    } else {
      segments.push({ bullets: isBullet, lines: [isBullet ? line.replace(/^[-•]\s+/, "") : line] });
    }
  }
  return segments.filter((segment) => segment.lines.length > 0);
}

function RichLines({ text }: { text: string }) {
  return (
    <div className="space-y-3 text-sm leading-relaxed">
      {toSegments(text).map((segment, index) =>
        segment.bullets ? (
          <ul key={index} className="list-disc space-y-1.5 pl-5">
            {segment.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : (
          <p key={index} className="whitespace-pre-line">
            {segment.lines.join("\n")}
          </p>
        ),
      )}
    </div>
  );
}

interface StandardDialogProps {
  options: readonly ReferenceStandard[];
  initialId: string;
  onClose: () => void;
}

export function StandardDialog({ options, initialId, onClose }: StandardDialogProps) {
  const t = useT();
  const [activeId, setActiveId] = useState(initialId);
  const [tab, setTab] = useState<TabId>("overview");
  const tabListRef = useRef<HTMLDivElement>(null);
  const standard = options.find((option) => option.id === activeId) ?? options[0];
  useEffect(() => {
    const selected = tabListRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    selected?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [tab]);
  if (standard === undefined) {
    return null;
  }
  const content = tab === "overview" ? standard.overview : tab === "scope" ? standard.scope : tab === "benefits" ? standard.benefits : "";
  return (
    <Modal title={t("Thông tin chuẩn tham chiếu")} onClose={onClose} size="wide">
      {options.length > 1 ? (
        <div role="group" aria-label={t("Chọn chuẩn")} className="mb-4 flex flex-wrap gap-2 border-b border-border pb-4">
          {options.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={option.id === standard.id}
              aria-label={option.name}
              onClick={() => {
                setActiveId(option.id);
                setTab("overview");
              }}
              className={cn(
                "flex h-12 w-24 items-center justify-center rounded-control border bg-white p-1.5",
                option.id === standard.id ? "border-primary-700 ring-1 ring-primary-700" : "border-border hover:border-border-strong",
              )}
            >
              {option.logoUrl !== "" ? (
                <img src={option.logoUrl} alt="" className="max-h-full max-w-full object-contain" />
              ) : (
                <span className="text-center text-[0.625rem] font-semibold leading-tight">{option.name}</span>
              )}
            </button>
          ))}
        </div>
      ) : null}
      <div className="flex flex-col gap-5 sm:flex-row sm:gap-8">
        <div className="flex flex-col items-center justify-center gap-2 text-center sm:w-64 sm:shrink-0 sm:border-r sm:border-border sm:pr-8">
          {standard.logoUrl !== "" ? (
            <img src={standard.logoUrl} alt={standard.name} className="max-h-32 w-full object-contain sm:max-h-44" />
          ) : null}
          <p className="font-semibold">{standard.name}</p>
          {standard.subtitle !== "" ? <p className="text-xs text-muted">{standard.subtitle}</p> : null}
        </div>
        <div className="min-w-0 flex-1">
          <div
            ref={tabListRef}
            role="tablist"
            aria-label={standard.name}
            className="scrollbar-slim flex gap-x-5 overflow-x-auto overflow-y-hidden border-b border-border"
          >
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={cn(
                  "-mb-px shrink-0 whitespace-nowrap border-b-2 py-2 text-sm",
                  tab === item.id ? "border-primary-700 font-semibold text-primary-800" : "border-transparent text-muted hover:text-foreground",
                )}
              >
                {t(item.label)}
              </button>
            ))}
          </div>
          <div role="tabpanel" className="pt-4 sm:min-h-56">
            {tab === "links" ? (
              standard.links.length === 0 ? (
                <p className="text-sm text-muted">{t("Nội dung đang được cập nhật.")}</p>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm">{t("Tham khảo các tài liệu chính thức từ {name}:", { name: standard.name })}</p>
                  <ul className="divide-y divide-border">
                    {standard.links.map((link) => (
                      <li key={link.url}>
                        <a
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-primary-800"
                        >
                          <span className="min-w-0">
                            <span className="block font-medium">{link.label}</span>
                            <span className="block truncate text-xs text-muted">{link.url}</span>
                          </span>
                          <ExternalLink aria-hidden className="size-4 shrink-0 text-muted" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )
            ) : content.trim() === "" ? (
              <p className="text-sm text-muted">{t("Nội dung đang được cập nhật.")}</p>
            ) : (
              <RichLines text={content} />
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
