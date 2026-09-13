import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

const palette = [
  "bg-[oklch(0.92_0.05_178)] text-[oklch(0.35_0.07_178)] dark:bg-[oklch(0.3_0.05_178)] dark:text-[oklch(0.85_0.07_178)]",
  "bg-[oklch(0.93_0.05_70)] text-[oklch(0.4_0.09_70)] dark:bg-[oklch(0.32_0.06_70)] dark:text-[oklch(0.86_0.09_70)]",
  "bg-[oklch(0.93_0.04_250)] text-[oklch(0.38_0.09_250)] dark:bg-[oklch(0.3_0.06_250)] dark:text-[oklch(0.85_0.07_250)]",
  "bg-[oklch(0.93_0.05_330)] text-[oklch(0.4_0.1_330)] dark:bg-[oklch(0.32_0.07_330)] dark:text-[oklch(0.86_0.08_330)]",
  "bg-[oklch(0.93_0.05_150)] text-[oklch(0.38_0.09_150)] dark:bg-[oklch(0.3_0.06_150)] dark:text-[oklch(0.85_0.08_150)]",
];

function hash(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

export function ClientAvatar({ name, className }: { name: string; className?: string }) {
  const color = palette[hash(name) % palette.length];
  return (
    <Avatar className={cn("size-9", className)}>
      <AvatarFallback className={cn("text-xs font-semibold", color)}>{initials(name) || "?"}</AvatarFallback>
    </Avatar>
  );
}
