import { useT } from "@/features/locale";
import { cn } from "@/lib/cn";

import type { CategoryOption } from "../types";

interface FilterChipsProps {
  options: readonly CategoryOption[];
  value: string;
  onChange: (value: string) => void;
  allLabel?: string;
}

export function FilterChips({
  options,
  value,
  onChange,
  allLabel,
}: FilterChipsProps) {
  const t = useT();
  const all = allLabel ?? t("Tất cả");
  const items = [
    { code: "", text: all },
    ...options.map((option) => ({ code: option.code, text: option.label ?? t(option.name) })),
  ];
  return (
    <div role="group" aria-label={t("Lọc theo chủ đề")} className="flex flex-wrap gap-2">
      {items.map((item) => {
        const isActive = item.code === value;
        return (
          <button
            key={item.code === "" ? "all" : item.code}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(item.code)}
            className={cn(
              "rounded-full px-4 py-1.5 text-sm font-semibold transition-colors",
              isActive
                ? "bg-primary-200 text-primary-900"
                : "text-foreground hover:bg-surface-muted",
            )}
          >
            {item.text}
          </button>
        );
      })}
    </div>
  );
}
