import { FILE_EXTENSIONS, type FileMime } from "../files/file-rules.js";

export function downloadName(fallback: string, mime: string, original: string | null): string {
  const extension = FILE_EXTENSIONS[mime as FileMime] ?? "bin";
  const base = (original ?? fallback).replace(/\.[A-Za-z0-9]+$/, "").replace(/[^\p{L}\p{N}._ -]/gu, "_");
  return `${base.slice(0, 100) || fallback}.${extension}`;
}

export function attachmentDisposition(name: string): string {
  return `attachment; filename*=UTF-8''${encodeURIComponent(name)}`;
}
