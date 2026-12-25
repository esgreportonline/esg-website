export const VIDEO_PROVIDERS = ["youtube", "vimeo", "facebook"] as const;

export type VideoProvider = (typeof VIDEO_PROVIDERS)[number];

export interface VideoEmbed {
  readonly provider: VideoProvider;
  readonly embedUrl: string;
  readonly watchUrl: string;
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d{5,12}$/;
const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"]);
const VIMEO_HOSTS = new Set(["vimeo.com", "www.vimeo.com", "player.vimeo.com"]);
const FACEBOOK_HOSTS = new Set(["facebook.com", "www.facebook.com", "m.facebook.com", "web.facebook.com", "fb.watch"]);

function parseUrl(value: string): URL | null {
  const text = value.trim();
  if (text === "" || text.length > 500 || /\s/.test(text)) {
    return null;
  }
  const withScheme = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withScheme);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

function segments(url: URL): string[] {
  return url.pathname.split("/").filter((part) => part !== "");
}

function youtube(url: URL): VideoEmbed | null {
  const host = url.hostname.toLowerCase();
  const parts = segments(url);
  let id: string | undefined;
  if (host === "youtu.be") {
    id = parts[0];
  } else if (YOUTUBE_HOSTS.has(host)) {
    const first = parts[0];
    if (first === "watch") {
      id = url.searchParams.get("v") ?? undefined;
    } else if (first === "embed" || first === "shorts" || first === "live" || first === "v") {
      id = parts[1];
    }
  }
  if (id === undefined || !YOUTUBE_ID.test(id)) {
    return null;
  }
  return {
    provider: "youtube",
    embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0`,
    watchUrl: `https://www.youtube.com/watch?v=${id}`,
  };
}

function vimeo(url: URL): VideoEmbed | null {
  if (!VIMEO_HOSTS.has(url.hostname.toLowerCase())) {
    return null;
  }
  const id = segments(url).find((part) => VIMEO_ID.test(part));
  if (id === undefined) {
    return null;
  }
  return {
    provider: "vimeo",
    embedUrl: `https://player.vimeo.com/video/${id}`,
    watchUrl: `https://vimeo.com/${id}`,
  };
}

function facebook(url: URL): VideoEmbed | null {
  const host = url.hostname.toLowerCase();
  if (!FACEBOOK_HOSTS.has(host)) {
    return null;
  }
  const parts = segments(url);
  const isShort = host === "fb.watch" && parts.length >= 1;
  const isVideo =
    parts.includes("videos") ||
    parts.includes("reel") ||
    (parts[0] === "watch" && url.searchParams.has("v")) ||
    (parts[0] === "video.php" && url.searchParams.has("v"));
  if (!isShort && !isVideo) {
    return null;
  }
  const clean = new URL(url.toString());
  clean.protocol = "https:";
  clean.hash = "";
  const watchUrl = clean.toString();
  return {
    provider: "facebook",
    embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(watchUrl)}&show_text=false`,
    watchUrl,
  };
}

export function parseVideoLink(value: string): VideoEmbed | null {
  const url = parseUrl(value);
  if (url === null) {
    return null;
  }
  return youtube(url) ?? vimeo(url) ?? facebook(url);
}
