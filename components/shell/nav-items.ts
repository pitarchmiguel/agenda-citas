import { CalendarDays, Settings, Sun, Users, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

export const NAV_ITEMS: NavItem[] = [
  { href: "/hoy", label: "Hoy", icon: Sun },
  { href: "/agenda", label: "Agenda", icon: CalendarDays },
  { href: "/clientes", label: "Clientes", icon: Users },
  { href: "/ajustes", label: "Ajustes", icon: Settings },
];

/** Cookie que recuerda si el panel lateral está plegado. */
export const SIDEBAR_COOKIE = "sidebar";
