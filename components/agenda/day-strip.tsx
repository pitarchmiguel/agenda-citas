"use client";

import { useEffect, useRef } from "react";
import { addDays, format } from "date-fns";
import { es } from "date-fns/locale";
import { CalendarIcon } from "lucide-react";
import { toZonedTime } from "date-fns-tz";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Selector de día: tira horizontal de los próximos días + calendario para fechas lejanas. */
export function DayStrip({
  value,
  onChange,
  timezone,
  days = 21,
  isDisabled,
}: {
  value: string;
  onChange: (dateKey: string) => void;
  timezone: string;
  days?: number;
  isDisabled?: (dateKey: string) => boolean;
}) {
  const today = toZonedTime(new Date(), timezone);
  const list = Array.from({ length: days }, (_, i) => addDays(today, i));
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>(`[data-key="${value}"]`);
    el?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [value]);

  const inStrip = list.some((d) => format(d, "yyyy-MM-dd") === value);

  return (
    <div className="flex items-center gap-2">
      <div ref={ref} className="scrollbar-none -mx-1 flex flex-1 gap-1.5 overflow-x-auto px-1 py-1">
        {list.map((d) => {
          const key = format(d, "yyyy-MM-dd");
          const active = key === value;
          const disabled = isDisabled?.(key) ?? false;
          return (
            <button
              key={key}
              type="button"
              data-key={key}
              disabled={disabled}
              onClick={() => onChange(key)}
              className={cn(
                "flex w-12 shrink-0 flex-col items-center rounded-lg border py-1.5 text-center transition-colors",
                active
                  ? "border-primary bg-primary text-primary-foreground shadow-sm"
                  : "border-border bg-card hover:bg-muted disabled:opacity-35 disabled:hover:bg-card",
              )}
            >
              <span className={cn("text-[10px] font-medium uppercase", active ? "text-primary-foreground/80" : "text-muted-foreground")}>
                {format(d, "EEE", { locale: es }).replace(".", "")}
              </span>
              <span className="text-base font-semibold leading-tight">{format(d, "d")}</span>
              <span className={cn("text-[10px]", active ? "text-primary-foreground/80" : "text-muted-foreground")}>
                {format(d, "MMM", { locale: es }).replace(".", "")}
              </span>
            </button>
          );
        })}
      </div>
      <Popover>
        <PopoverTrigger asChild>
          <Button variant={inStrip ? "outline" : "default"} size="icon-lg" className="shrink-0" aria-label="Elegir fecha">
            <CalendarIcon />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="end">
          <Calendar
            mode="single"
            locale={es}
            selected={new Date(`${value}T12:00:00`)}
            onSelect={(d) => d && onChange(format(d, "yyyy-MM-dd"))}
            disabled={(d) => d < new Date(format(today, "yyyy-MM-dd") + "T00:00:00") || (isDisabled?.(format(d, "yyyy-MM-dd")) ?? false)}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}
