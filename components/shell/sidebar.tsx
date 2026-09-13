"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
import { Logo } from "@/components/common/logo";
import { NAV_ITEMS, SIDEBAR_COOKIE } from "./nav-items";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAppointmentSheet } from "@/components/agenda/appointment-sheet-provider";
import { UserMenu, type UserMenuProps } from "./user-menu";

export function Sidebar({ businessName, user, defaultCollapsed = false }: { businessName: string; user: UserMenuProps["user"]; defaultCollapsed?: boolean }) {
  const pathname = usePathname();
  const { openNew } = useAppointmentSheet();
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "open"}; path=/; max-age=31536000; samesite=lax`;
  };

  return (
    <aside
      data-collapsed={collapsed}
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground transition-[width] duration-200 ease-in-out md:flex",
        collapsed ? "w-16" : "w-60",
      )}
    >
      <div className={cn("flex items-center gap-2.5 pt-5 pb-4", collapsed ? "flex-col px-2" : "px-4")}>
        <Logo className="size-9 shrink-0" title={businessName} />
        {!collapsed && (
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold leading-tight">{businessName}</p>
            <p className="text-[11px] text-muted-foreground">Agenda</p>
          </div>
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm" onClick={toggle} aria-label={collapsed ? "Mostrar panel" : "Ocultar panel"} className="text-muted-foreground">
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">{collapsed ? "Mostrar panel" : "Ocultar panel"}</TooltipContent>
        </Tooltip>
      </div>

      <div className={cn("pb-3", collapsed ? "px-2" : "px-3")}>
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="icon-lg" className="w-full" onClick={() => openNew()} aria-label="Nueva cita">
                <Plus />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">Nueva cita</TooltipContent>
          </Tooltip>
        ) : (
          <Button className="w-full justify-start" onClick={() => openNew()}>
            <Plus data-icon="inline-start" />
            Nueva cita
          </Button>
        )}
      </div>

      <nav className={cn("flex flex-col gap-0.5", collapsed ? "px-2" : "px-3")}>
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          const link = (
            <Link
              key={href}
              href={href}
              aria-label={label}
              className={cn(
                "flex h-9 items-center gap-2.5 rounded-lg text-sm font-medium transition-colors",
                collapsed ? "justify-center px-0" : "px-2.5",
                active
                  ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_0_0_0_1px_var(--sidebar-border)]"
                  : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
              )}
            >
              <Icon className={cn("size-4 shrink-0", active && "text-primary")} />
              {!collapsed && label}
            </Link>
          );
          if (!collapsed) return link;
          return (
            <Tooltip key={href}>
              <TooltipTrigger asChild>{link}</TooltipTrigger>
              <TooltipContent side="right">{label}</TooltipContent>
            </Tooltip>
          );
        })}
      </nav>

      <div className={cn("mt-auto border-t", collapsed ? "p-2" : "p-3")}>
        <UserMenu user={user} compact={collapsed} />
      </div>
    </aside>
  );
}
