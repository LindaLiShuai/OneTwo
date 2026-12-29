"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { setViewTarget } from "@/actions/view";
import { Select } from "@/components/ui/field";

export interface ViewOption {
  id: number;
  name: string;
  relation: string;
  isSelf: boolean;
}

export function ViewSwitcher({
  members,
  currentId,
}: {
  members: ViewOption[];
  currentId: number;
}) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  if (members.length <= 1) return null;
  return (
    <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span className="hidden sm:inline">当前查看</span>
      <Select
        aria-label="切换查看的成员"
        className="h-8 w-auto max-w-32 py-0 text-xs sm:max-w-40"
        value={String(currentId)}
        disabled={pending}
        onChange={(e) => {
          const id = Number(e.target.value);
          if (!Number.isInteger(id) || id === currentId) return;
          startTransition(async () => {
            await setViewTarget(id);
            router.refresh();
          });
        }}
      >
        {members.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
            {m.isSelf ? "（我）" : `（${m.relation}）`}
          </option>
        ))}
      </Select>
    </label>
  );
}
