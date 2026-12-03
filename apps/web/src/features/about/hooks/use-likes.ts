"use client";

import { useCallback, useSyncExternalStore } from "react";

import { apiSend } from "@/lib/api-client";

const listeners = new Set<() => void>();
const counts = new Map<string, number>();

function storageKey(slug: string): string {
  return `esg-studio:liked:${slug}`;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function notify(): void {
  listeners.forEach((listener) => listener());
}

function readLiked(slug: string): boolean {
  try {
    return window.localStorage.getItem(storageKey(slug)) === "1";
  } catch {
    return false;
  }
}

function writeLiked(slug: string, liked: boolean): void {
  try {
    if (liked) {
      window.localStorage.setItem(storageKey(slug), "1");
    } else {
      window.localStorage.removeItem(storageKey(slug));
    }
  } catch {
    return;
  }
}

function readLikesFromResponse(payload: unknown): number | null {
  if (typeof payload !== "object" || payload === null) {
    return null;
  }
  const likes = (payload as Record<string, unknown>)["likes"];
  return typeof likes === "number" ? likes : null;
}

export function useLikes(
  postId: string,
  slug: string,
  serverLikes: number,
): { liked: boolean; count: number; toggle: () => void } {
  const liked = useSyncExternalStore(
    subscribe,
    () => readLiked(slug),
    () => false,
  );
  const count = useSyncExternalStore(
    subscribe,
    () => counts.get(postId) ?? serverLikes,
    () => serverLikes,
  );

  const toggle = useCallback(() => {
    const nextLiked = !readLiked(slug);
    const delta = nextLiked ? 1 : -1;
    writeLiked(slug, nextLiked);
    counts.set(postId, Math.max(0, (counts.get(postId) ?? serverLikes) + delta));
    notify();

    void apiSend(`/posts/${encodeURIComponent(postId)}/like`, nextLiked ? "POST" : "DELETE")
      .then((payload) => {
        const likes = readLikesFromResponse(payload);
        if (likes !== null) {
          counts.set(postId, likes);
          notify();
        }
      })
      .catch(() => undefined);
  }, [postId, serverLikes, slug]);

  return { liked, count: liked ? Math.max(count, 1) : count, toggle };
}
