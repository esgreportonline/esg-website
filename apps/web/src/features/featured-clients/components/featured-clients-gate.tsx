"use client";

import type { ReactNode } from "react";

import { useBarePathname } from "@/features/locale";
import { ABOUT_PATH } from "@/features/about/constants";

export function FeaturedClientsGate({ children }: { children: ReactNode }) {
  const pathname = useBarePathname().replace(/\/+$/, "");
  if (pathname !== ABOUT_PATH && pathname !== `${ABOUT_PATH}/tin-tuc`) {
    return null;
  }
  return <>{children}</>;
}
