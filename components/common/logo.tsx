import { cn } from "@/lib/utils";

/**
 * Logo de la empresa: corazón formado por media naranja (gajos) y media zanahoria.
 * `tone`: "color" (normal), "gray" (base del cargador) o "ink" (relleno negro del cargador).
 */
export type LogoTone = "color" | "gray" | "ink";

export function Logo({ className, tone = "color", title = "Logo" }: { className?: string; tone?: LogoTone; title?: string }) {
  const palettes: Record<LogoTone, { peach: string; segment: string; orange: string; green: string; leaf: string; ink: string; dot: string }> = {
    color: { peach: "#F8CBA0", segment: "#F5A45A", orange: "#F0521C", green: "#3B8A2E", leaf: "#7DBE4E", ink: "#1C1C1C", dot: "#1C1C1C" },
    // Apagado (tokens del tema, funciona en claro y oscuro): base del cargador
    gray: { peach: "var(--muted)", segment: "var(--border)", orange: "var(--border)", green: "var(--border)", leaf: "var(--muted)", ink: "var(--muted-foreground)", dot: "var(--muted-foreground)" },
    // Negro: relleno del cargador
    ink: { peach: "#3A3A3A", segment: "#222222", orange: "#1C1C1C", green: "#222222", leaf: "#3A3A3A", ink: "#0E0E0E", dot: "#0E0E0E" },
  };
  const c = palettes[tone];

  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={title} className={cn("block", className)} fill="none">
      {/* Corazón base (mitad naranja) */}
      <path
        d="M50 90 C 22 68, 6 48, 10 31 C 13 17, 32 13, 47 27 C 62 13, 84 15, 89 31 C 94 48, 78 68, 50 90 Z"
        fill={c.peach}
        stroke={c.ink}
        strokeWidth="4.5"
        strokeLinejoin="round"
      />
      {/* Gajos */}
      <path d="M43 36 C 34 31, 22 33, 20 42 C 28 44, 38 43, 43 36 Z" fill={c.segment} stroke={c.ink} strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M42 46 C 30 45, 20 50, 22 60 C 31 60, 39 55, 42 46 Z" fill={c.segment} stroke={c.ink} strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M43 57 C 34 62, 31 70, 36 78 C 42 73, 45 66, 43 57 Z" fill={c.segment} stroke={c.ink} strokeWidth="3.5" strokeLinejoin="round" />
      {/* Mitad zanahoria */}
      <path
        d="M47 27 C 62 13, 84 15, 89 31 C 94 48, 78 68, 50 90 C 46 72, 41 46, 47 27 Z"
        fill={c.orange}
        stroke={c.ink}
        strokeWidth="4.5"
        strokeLinejoin="round"
      />
      <circle cx="66" cy="37" r="3.6" fill={c.dot} />
      <circle cx="77" cy="42" r="3.2" fill={c.dot} />
      <circle cx="69" cy="51" r="3.2" fill={c.dot} />
      {/* Tallo y hoja */}
      <path d="M47 28 L 45 13 C 50 9, 56 10, 57 15 L 54 28 Z" fill={c.green} stroke={c.ink} strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M55 20 C 64 8, 78 8, 88 12 C 80 22, 66 26, 55 20 Z" fill={c.leaf} stroke={c.ink} strokeWidth="3.5" strokeLinejoin="round" />
    </svg>
  );
}

/** Logo apagado que se va rellenando de color de abajo arriba (estado de carga). */
export function LogoLoader({ className, label = "Cargando" }: { className?: string; label?: string }) {
  return (
    <div className={cn("relative", className)} role="status" aria-live="polite" aria-label={label}>
      <Logo tone="gray" className="size-full" title="" />
      <div className="logo-fill absolute inset-0">
        <Logo tone="color" className="size-full" title="" />
      </div>
    </div>
  );
}

/** Pantalla de carga centrada, usada por los loading.tsx. */
export function LoadingScreen({ text = "Cargando…", className }: { text?: string; className?: string }) {
  return (
    <div className={cn("flex min-h-[60dvh] flex-col items-center justify-center gap-4", className)}>
      <LogoLoader className="size-20" />
      <p className="text-sm text-muted-foreground">{text}</p>
    </div>
  );
}
