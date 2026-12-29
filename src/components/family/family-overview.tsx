"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setViewTarget } from "@/actions/view";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { MODULE_LABELS, type FamilyModule } from "@/lib/permissions";
import type { FamilyMemberOverview } from "@/lib/agg";

export function FamilyOverviewCards({ members }: { members: FamilyMemberOverview[] }) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();

  function pick(id: number) {
    if (pending) return;
    setPendingId(id);
    startTransition(async () => {
      await setViewTarget(id);
      router.refresh();
      setPendingId(null);
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium text-muted-foreground">家庭成员</h2>
        <span className="text-xs text-muted-foreground">点击卡片切换查看对象</span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {members.map((m) => {
          const active = m.isTarget;
          return (
            <button
              key={m.id}
              type="button"
              disabled={pending || active}
              onClick={() => pick(m.id)}
              className={cn(
                "relative rounded-xl border bg-card p-3 text-left shadow-xs transition-colors disabled:cursor-default",
                active
                  ? "border-primary ring-1 ring-primary/30"
                  : "border-border hover:border-primary/50",
                pendingId === m.id && "opacity-60"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium">
                  {m.name}
                  {m.isSelf && <span className="ml-1 text-xs font-normal text-muted-foreground">我</span>}
                </span>
                <Badge variant={m.module === "pregnancy" ? "accent" : "secondary"}>
                  {MODULE_LABELS[m.module as FamilyModule] ?? m.module}
                </Badge>
              </div>
              <div className="mt-0.5 truncate text-xs text-muted-foreground">
                {m.relation} · {m.subtitle}
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                <span
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    m.todayRecorded ? "bg-success" : "bg-muted-foreground/40"
                  )}
                />
                <span className={m.todayRecorded ? "text-foreground" : "text-muted-foreground"}>
                  {m.todayLine}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
