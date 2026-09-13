import { cn } from "@/lib/utils";
import type { AppointmentStatus } from "@/lib/supabase/database.types";
import { STATUS_LABEL } from "@/lib/format";

const styles: Record<AppointmentStatus, string> = {
  pending: "bg-status-pending-bg text-status-pending",
  confirmed: "bg-status-confirmed-bg text-status-confirmed",
  cancelled: "bg-status-cancelled-bg text-status-cancelled line-through decoration-status-cancelled/50",
  completed: "bg-status-completed-bg text-status-completed",
  no_show: "bg-status-noshow-bg text-status-noshow",
};

const dots: Record<AppointmentStatus, string> = {
  pending: "bg-status-pending",
  confirmed: "bg-status-confirmed",
  cancelled: "bg-status-cancelled",
  completed: "bg-status-completed",
  no_show: "bg-status-noshow",
};

export function StatusBadge({ status, className, dot = true }: { status: AppointmentStatus; className?: string; dot?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1.5 rounded-full px-2 text-[11px] font-medium leading-none tracking-wide",
        styles[status],
        className,
      )}
    >
      {dot && <span className={cn("size-1.5 rounded-full", dots[status])} />}
      {STATUS_LABEL[status]}
    </span>
  );
}

export function StatusDot({ status, className }: { status: AppointmentStatus; className?: string }) {
  return <span className={cn("inline-block size-2 shrink-0 rounded-full", dots[status], className)} />;
}
