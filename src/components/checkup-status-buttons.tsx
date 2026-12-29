"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { setCheckupStatus } from "@/actions/checkup";
import { CHECKUP_STATUS_LABELS } from "@/lib/constants";
import { cn } from "@/lib/utils";

const activeClass: Record<string, string> = {
  pending: "border-transparent bg-secondary text-secondary-foreground font-medium",
  scheduled: "border-warning/50 bg-warning/20 text-warning-foreground font-medium",
  done: "border-transparent bg-success text-success-foreground font-medium",
  skipped: "border-border bg-muted text-muted-foreground line-through",
};

export function CheckupStatusButtons({
  scheduleId,
  status,
  readOnly = false,
}: {
  scheduleId: number;
  status: string;
  readOnly?: boolean;
}) {
  const [pending, startTransition] = useTransition();

  function set(s: string) {
    if (s === status) return;
    startTransition(async () => {
      const res = await setCheckupStatus(scheduleId, s);
      if (!res.ok) toast.error(res.error);
    });
  }

  if (readOnly) return null;

  return (
    <div className="flex flex-wrap gap-1">
      {Object.entries(CHECKUP_STATUS_LABELS).map(([k, label]) => (
        <button
          key={k}
          type="button"
          disabled={pending}
          onClick={() => set(k)}
          className={cn(
            "cursor-pointer rounded-full border px-2 py-0.5 text-[11px] transition-colors disabled:opacity-50",
            k === status
              ? activeClass[k]
              : "border-border bg-card text-muted-foreground hover:bg-muted"
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
