"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { ReferenceStandardsInput } from "@esg/shared";

import { pickStandards } from "../lib/pick-standards";
import { StandardDialog } from "./standard-dialog";

interface ReferenceStandardsContextValue {
  config: ReferenceStandardsInput;
  open: (ids: readonly string[], activeId: string) => void;
}

const ReferenceStandardsContext = createContext<ReferenceStandardsContextValue | null>(null);

interface DialogState {
  ids: readonly string[];
  activeId: string;
}

export function ReferenceStandardsProvider({
  config,
  children,
}: {
  config: ReferenceStandardsInput;
  children: ReactNode;
}) {
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const open = useCallback((ids: readonly string[], activeId: string) => setDialog({ ids, activeId }), []);
  const value = useMemo(() => ({ config, open }), [config, open]);
  const options = dialog === null ? [] : pickStandards(config, dialog.ids);
  return (
    <ReferenceStandardsContext.Provider value={value}>
      {children}
      {dialog !== null && options.length > 0 ? (
        <StandardDialog
          options={options}
          initialId={dialog.activeId}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </ReferenceStandardsContext.Provider>
  );
}

export function useReferenceStandards(): ReferenceStandardsContextValue {
  const value = useContext(ReferenceStandardsContext);
  if (value === null) {
    return { config: { standards: [], general: [], strip: [], groups: { E: { ids: [], extra: "" }, S: { ids: [], extra: "" }, G: { ids: [], extra: "" } } }, open: () => undefined };
  }
  return value;
}
