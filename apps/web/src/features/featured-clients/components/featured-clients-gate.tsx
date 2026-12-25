"use client";

import type { ReactNode } from "react";

import { useBarePathname } from "@/features/locale";
import { ABOUT_PATH } from "@/features/about/constants";

export function FeaturedClientsGate({ children }: { children: ReactNode }) {
  const pathname = useBarePathname().replace(/\/+$/, "");
  const visible = [ABOUT_PATH, `${ABOUT_PATH}/tin-tuc`, `${ABOUT_PATH}/bao-chi`];
  if (!visible.includes(pathname)) {
    return null;
  }
  return <>{children}</>;
}
