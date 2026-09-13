"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { NAV_ITEMS } from "./nav-items";
import { cn } from "@/lib/utils";
import { useAppointmentSheet } from "@/components/agenda/appointment-sheet-provider";

export function BottomNav() {
  const pathname = usePathname();
  const { openNew } = useAppointmentSheet();
  const [a, b, c, d] = NAV_ITEMS;

  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t bg-background/90 backdrop-blur-md md:hidden">
      <div className="flex h-14 items-stretch">
        <Item item={a!} pathname={pathname} />
        <Item item={b!} pathname={pathname} />
        <div className="flex flex-1 items-center justify-center">
          <button
            type="button"
            onClick={() => openNew()}
            aria-label="Nueva cita"
            className="-mt-6 flex size-13 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 ring-4 ring-background transition-transform active:scale-95"
          >
            <Plus className="size-6" />
          </button>
        </div>
        <Item item={c!} pathname={pathname} />
        <Item item={d!} pathname={pathname} />
      </div>
    </nav>
  );
}

function Item({ item: { href, label, icon: Icon }, pathname }: { item: (typeof NAV_ITEMS)[number]; pathname: string }) {
  const active = pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      className={cn(
        "flex flex-1 flex-col items-center justify-center gap-1 py-1.5 text-[10.5px] font-medium transition-colors",
        active ? "text-primary" : "text-muted-foreground",
      )}
    >
      <Icon className="size-5" strokeWidth={active ? 2.25 : 1.75} />
      {label}
    </Link>
  );
}
