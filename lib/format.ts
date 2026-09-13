import { format, formatDistanceToNowStrict, isSameDay, isToday, isTomorrow } from "date-fns";
import { es } from "date-fns/locale";
import { formatInTimeZone, fromZonedTime, toZonedTime } from "date-fns-tz";

export const DEFAULT_TZ = "Europe/Madrid";

export function fmtTime(date: Date | string, tz = DEFAULT_TZ) {
  return formatInTimeZone(new Date(date), tz, "HH:mm");
}

export function fmtDate(date: Date | string, tz = DEFAULT_TZ, pattern = "EEEE d 'de' MMMM") {
  return formatInTimeZone(new Date(date), tz, pattern, { locale: es });
}

export function fmtDateShort(date: Date | string, tz = DEFAULT_TZ) {
  return formatInTimeZone(new Date(date), tz, "d MMM yyyy", { locale: es });
}

export function fmtDateTime(date: Date | string, tz = DEFAULT_TZ) {
  return formatInTimeZone(new Date(date), tz, "EEE d MMM, HH:mm", { locale: es });
}

/** "Hoy", "Mañana" o el día formateado. */
export function fmtRelativeDay(date: Date | string, tz = DEFAULT_TZ) {
  const d = toZonedTime(new Date(date), tz);
  const now = toZonedTime(new Date(), tz);
  if (isSameDay(d, now)) return "Hoy";
  if (isTomorrow(d) && isToday(now)) return "Mañana";
  return format(d, "EEEE d 'de' MMMM", { locale: es });
}

export function fmtAgo(date: Date | string) {
  return formatDistanceToNowStrict(new Date(date), { locale: es, addSuffix: true });
}

/** yyyy-MM-dd de una fecha en la zona horaria del negocio. */
export function toDateKey(date: Date | string, tz = DEFAULT_TZ) {
  return formatInTimeZone(new Date(date), tz, "yyyy-MM-dd");
}

/** Convierte "yyyy-MM-dd" + "HH:mm" en la zona horaria dada a un Date UTC. */
export function zonedToUtc(dateKey: string, time: string, tz = DEFAULT_TZ) {
  return fromZonedTime(`${dateKey}T${time}:00`, tz);
}

export function fmtPrice(cents: number | null | undefined) {
  if (cents == null) return null;
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(cents / 100);
}

export function fmtDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Normaliza un teléfono español o internacional a E.164. Devuelve null si no es válido. */
export function normalizePhone(input: string, defaultCountry = "34"): string | null {
  let digits = input.replace(/[^\d+]/g, "");
  if (digits.startsWith("00")) digits = `+${digits.slice(2)}`;
  if (!digits.startsWith("+")) {
    if (digits.length === 9) digits = `+${defaultCountry}${digits}`;
    else if (digits.length > 9) digits = `+${digits}`;
    else return null;
  }
  if (!/^\+[1-9]\d{7,14}$/.test(digits)) return null;
  return digits;
}

export function fmtPhone(phone: string) {
  if (phone.startsWith("+34") && phone.length === 12) {
    const n = phone.slice(3);
    return `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`;
  }
  return phone;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export const STATUS_LABEL: Record<string, string> = {
  pending: "Pendiente",
  confirmed: "Confirmada",
  cancelled: "Cancelada",
  completed: "Completada",
  no_show: "No vino",
};

/** Primera letra en mayúscula (para fechas en castellano). */
export function ucfirst(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
