"use client";

import type { ReferenceStandard } from "@esg/shared";

import { useT } from "@/features/locale";
import { cn } from "@/lib/cn";

interface StandardLogoButtonProps {
  standard: ReferenceStandard;
  onOpen: () => void;
  className?: string;
  boxClassName?: string;
  showText?: "none" | "name" | "description" | "subtitle";
}

export function StandardLogoButton({
  standard,
  onOpen,
  className,
  boxClassName,
  showText = "none",
}: StandardLogoButtonProps) {
  const t = useT();
  const text =
    showText === "description" ? standard.description : showText === "subtitle" ? standard.subtitle : "";
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t("Xem thông tin chuẩn {name}", { name: standard.name })}
      className={cn("group flex flex-col items-center gap-1.5 text-center", className)}
    >
      <span className={cn("flex w-full items-center justify-center", boxClassName)}>
        {standard.logoUrl !== "" ? (
          <img
            src={standard.logoUrl}
            alt=""
            loading="lazy"
            className="max-h-full max-w-full rounded-control border border-border bg-white object-contain transition-colors group-hover:border-primary-700 group-focus-visible:border-primary-700"
          />
        ) : (
          <span className="rounded-control border border-border bg-white px-2 py-1 text-[0.6875rem] font-semibold text-primary-800">
            {standard.name}
          </span>
        )}
      </span>
      {showText !== "none" ? (
        <span className="block w-full">
          <span className="block text-xs font-semibold leading-tight">{standard.name}</span>
          {text !== "" ? (
            <span className="mt-0.5 line-clamp-3 block text-[0.6875rem] leading-tight text-muted">{text}</span>
          ) : null}
        </span>
      ) : null}
    </button>
  );
}
