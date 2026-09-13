"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppointmentSheet, type OpenNewOptions } from "./appointment-sheet-provider";

export function NewAppointmentButton({
  dateKey,
  client,
  variant = "default",
  label = "Nueva cita",
  size,
  className,
}: OpenNewOptions & { variant?: "default" | "outline" | "ghost" | "secondary"; label?: string; size?: "sm" | "default" | "lg"; className?: string }) {
  const { openNew } = useAppointmentSheet();
  return (
    <Button variant={variant} size={size} className={className} onClick={() => openNew({ dateKey, client })}>
      <Plus data-icon="inline-start" />
      {label}
    </Button>
  );
}
