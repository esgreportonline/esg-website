"use client";

import { Heart } from "lucide-react";

import { useT } from "@/features/locale";
import { cn } from "@/lib/cn";

import { useLikes } from "../hooks/use-likes";

interface LikeButtonProps {
  postId: string;
  slug: string;
  likes: number;
}

export function LikeButton({ postId, slug, likes }: LikeButtonProps) {
  const t = useT();
  const { liked, count, toggle } = useLikes(postId, slug, likes);
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={liked}
      className="inline-flex items-center gap-2 rounded-control border border-border bg-surface px-3.5 py-2 text-sm font-semibold transition-colors hover:bg-surface-muted"
    >
      <Heart
        aria-hidden
        className={cn(
          "size-5",
          liked ? "fill-danger-600 text-danger-600" : "text-foreground",
        )}
      />
      {t("Thả tim")}
      <span className="tabular-nums">{count}</span>
    </button>
  );
}
