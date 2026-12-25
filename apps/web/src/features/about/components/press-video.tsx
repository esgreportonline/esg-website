"use client";

import { parseVideoLink, type PressVideo } from "@esg/shared";

import { useT } from "@/features/locale";

export function PressVideoPlayer({ item }: { item: PressVideo }) {
  const t = useT();
  const embed = item.videoLink === "" ? null : parseVideoLink(item.videoLink);
  return (
    <div className="aspect-video w-full overflow-hidden rounded-card bg-black">
      {item.videoUrl !== "" ? (
        <video
          controls
          playsInline
          preload="metadata"
          src={item.videoUrl}
          aria-label={item.title}
          className="size-full"
        />
      ) : embed !== null ? (
        <iframe
          src={embed.embedUrl}
          title={item.title}
          loading="lazy"
          allow="fullscreen; picture-in-picture; encrypted-media; clipboard-write"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="size-full border-0"
        />
      ) : (
        <p className="flex size-full items-center justify-center p-4 text-center text-sm text-white">
          {t("Không phát được video này.")}
        </p>
      )}
    </div>
  );
}
