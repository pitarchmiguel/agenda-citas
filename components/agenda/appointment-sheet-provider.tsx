"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { Client, Service } from "@/lib/supabase/database.types";
import type { AppointmentWithRelations as AppointmentFull } from "@/lib/supabase/database.types";
import { AppointmentSheet } from "./appointment-sheet";
import { BlockSheet } from "./block-sheet";

export type OpenNewOptions = { dateKey?: string; time?: string; client?: Pick<Client, "id" | "full_name" | "phone"> | null };

type Ctx = {
  openNew: (opts?: OpenNewOptions) => void;
  openEdit: (appointment: AppointmentFull) => void;
  openBlock: (opts?: { dateKey?: string; time?: string }) => void;
  close: () => void;
};

const AppointmentSheetContext = createContext<Ctx | null>(null);

export function useAppointmentSheet() {
  const ctx = useContext(AppointmentSheetContext);
  if (!ctx) throw new Error("useAppointmentSheet debe usarse dentro de AppointmentSheetProvider");
  return ctx;
}

export type SheetState =
  | { mode: "closed" }
  | { mode: "new"; dateKey?: string; time?: string; client?: OpenNewOptions["client"] }
  | { mode: "edit"; appointment: AppointmentFull }
  | { mode: "block"; dateKey?: string; time?: string };

export function AppointmentSheetProvider({
  children,
  services,
  timezone,
  businessName,
}: {
  children: React.ReactNode;
  services: Service[];
  timezone: string;
  businessName: string;
}) {
  const [state, setState] = useState<SheetState>({ mode: "closed" });
  const [key, setKey] = useState(0);

  const openNew = useCallback((opts?: OpenNewOptions) => {
    setKey((k) => k + 1);
    setState({ mode: "new", dateKey: opts?.dateKey, time: opts?.time, client: opts?.client ?? null });
  }, []);
  const openBlock = useCallback((opts?: { dateKey?: string; time?: string }) => {
    setKey((k) => k + 1);
    setState({ mode: "block", dateKey: opts?.dateKey, time: opts?.time });
  }, []);
  const openEdit = useCallback((appointment: AppointmentFull) => {
    setKey((k) => k + 1);
    setState({ mode: "edit", appointment });
  }, []);
  const close = useCallback(() => setState({ mode: "closed" }), []);

  const value = useMemo(() => ({ openNew, openEdit, openBlock, close }), [openNew, openEdit, openBlock, close]);

  return (
    <AppointmentSheetContext value={value}>
      {children}
      {state.mode === "block" ? (
        <BlockSheet key={key} open onOpenChange={(o) => !o && close()} timezone={timezone} initialDate={state.dateKey} initialTime={state.time} />
      ) : (
        <AppointmentSheet key={key} state={state} onClose={close} services={services} timezone={timezone} businessName={businessName} />
      )}
    </AppointmentSheetContext>
  );
}
