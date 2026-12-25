"use client";

import type { PressArticle, PressInput, PressVideo } from "@esg/shared";
import { ExternalLink } from "lucide-react";

import { useT } from "@/features/locale";

import { PressVideoPlayer } from "./press-video";

function VideoMeta({ item, large }: { item: PressVideo; large: boolean }) {
  return (
    <div className="mt-3">
      {item.source !== "" ? (
        <p className="text-xs font-semibold text-primary-700">{item.source}</p>
      ) : null}
      <h3 className={large ? "mt-1 text-2xl font-bold text-primary-800" : "mt-1 text-lg font-bold text-primary-800"}>
        {item.title}
      </h3>
      {item.description !== "" ? (
        <p className="mt-1 text-sm leading-relaxed text-muted">{item.description}</p>
      ) : null}
    </div>
  );
}

function ArticleList({ articles }: { articles: PressArticle[] }) {
  const t = useT();
  return (
    <aside className="h-fit rounded-card border border-border bg-surface p-5 shadow-card">
      <h2 className="text-xl font-bold text-primary-800">{t("Bài viết về nền tảng")}</h2>
      <ul className="mt-3 divide-y divide-border">
        {articles.map((article) => (
          <li key={article.id} className="py-4 first:pt-2 last:pb-0">
            {article.source !== "" ? (
              <p className="text-xs font-semibold text-primary-700">{article.source}</p>
            ) : null}
            <h3 className="mt-1 text-base font-bold leading-snug text-foreground">{article.title}</h3>
            {article.description !== "" ? (
              <p className="mt-1 text-sm leading-relaxed text-muted">{article.description}</p>
            ) : null}
            <a
              href={article.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-primary-700 underline-offset-2 hover:underline"
            >
              {t("Đọc bài gốc")}
              <ExternalLink className="size-3.5" aria-hidden />
              <span className="sr-only">{t("(mở trong tab mới)")}</span>
            </a>
          </li>
        ))}
      </ul>
    </aside>
  );
}

export function PressView({ press }: { press: PressInput }) {
  const t = useT();
  const videos = press.items.filter((item): item is PressVideo => item.kind === "video");
  const articles = press.items.filter((item): item is PressArticle => item.kind === "article");
  const [main, ...others] = videos;

  return (
    <div>
      <h1 className="text-4xl font-bold text-primary-800">{t("Báo chí & Truyền hình")}</h1>
      <p className="mt-2 text-muted">{t("Các phỏng vấn và bài viết từ bên ngoài về ESG Report Online.")}</p>

      {press.items.length === 0 ? (
        <p className="mt-8 rounded-card border border-border bg-surface p-6 text-center text-muted">
          {t("Nội dung đang được cập nhật.")}
        </p>
      ) : (
        <div className="mt-6 space-y-10">
          <div
            className={
              main !== undefined && articles.length > 0
                ? "grid items-start gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
                : "grid gap-8"
            }
          >
            {main !== undefined ? (
              <article className="min-w-0 rounded-card border border-border bg-surface p-3 shadow-card">
                <PressVideoPlayer item={main} />
                <div className="px-2 pb-3">
                  <VideoMeta item={main} large />
                </div>
              </article>
            ) : null}
            {articles.length > 0 ? <ArticleList articles={articles} /> : null}
          </div>

          {others.length > 0 ? (
            <section aria-label={t("Video khác")}>
              <h2 className="text-xl font-bold text-primary-800">{t("Video khác")}</h2>
              <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {others.map((item) => (
                  <article key={item.id} className="min-w-0">
                    <PressVideoPlayer item={item} />
                    <VideoMeta item={item} large={false} />
                  </article>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
