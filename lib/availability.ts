import { addMinutes, getISODay } from "date-fns";
import { toZonedTime } from "date-fns-tz";
import type { OpeningHours } from "@/lib/supabase/database.types";
import { zonedToUtc } from "@/lib/format";

export type Interval = { start: Date; end: Date };

export function overlaps(a: Interval, b: Interval) {
  return a.start < b.end && b.start < a.end;
}

export function parseOpeningHours(raw: unknown): OpeningHours {
  if (!raw || typeof raw !== "object") return {};
  return raw as OpeningHours;
}

/** Tramos de apertura (en UTC) para un día concreto. */
export function openingIntervalsFor(dateKey: string, hours: OpeningHours, tz: string): Interval[] {
  const noon = zonedToUtc(dateKey, "12:00", tz);
  const isoDay = String(getISODay(toZonedTime(noon, tz)));
  const ranges = hours[isoDay] ?? [];
  return ranges.map(([open, close]) => ({ start: zonedToUtc(dateKey, open, tz), end: zonedToUtc(dateKey, close, tz) }));
}

export type FreeSlotsInput = {
  dateKey: string;
  tz: string;
  openingHours: OpeningHours;
  slotMinutes: number;
  durationMinutes: number;
  busy: Interval[];
  /** No ofrecer huecos antes de now + minLeadMinutes. */
  now?: Date;
  minLeadMinutes?: number;
  /** Cita que se está moviendo: no cuenta como ocupada. */
  ignoreIntervalId?: string;
};

/** Devuelve las horas de inicio disponibles para un día. */
export function getFreeSlots(input: FreeSlotsInput): Date[] {
  const { dateKey, tz, openingHours, slotMinutes, durationMinutes, busy } = input;
  const now = input.now ?? new Date();
  const earliest = addMinutes(now, input.minLeadMinutes ?? 0);
  const result: Date[] = [];

  for (const range of openingIntervalsFor(dateKey, openingHours, tz)) {
    let cursor = range.start;
    while (addMinutes(cursor, durationMinutes) <= range.end) {
      const candidate = { start: cursor, end: addMinutes(cursor, durationMinutes) };
      const free = candidate.start >= earliest && !busy.some((b) => overlaps(candidate, b));
      if (free) result.push(candidate.start);
      cursor = addMinutes(cursor, slotMinutes);
    }
  }
  return result;
}

/** true si el día tiene algún tramo de apertura. */
export function isOpenDay(dateKey: string, hours: OpeningHours, tz: string) {
  return openingIntervalsFor(dateKey, hours, tz).length > 0;
}
