"use client";

import { useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { setViewTarget } from "@/actions/view";
import { Select } from "@/components/ui/field";

export interface ViewOption {
  id: number;
  name: string;
  /** 相对当前登录人的称谓，自己为「我」 */
  kinLabel: string;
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
  const pathname = usePathname();
  if (members.length <= 1) return null;
  // 家族树首页本身就是按成员进入的主入口，不再显示顶部切换器
  if (pathname === "/") return null;
  const onMemberPage = pathname != null && pathname.startsWith("/member/");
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
            if (onMemberPage) router.push(`/member/${id}`);
            else router.refresh();
          });
        }}
      >
        {members.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}（{m.kinLabel}）
          </option>
        ))}
      </Select>
    </label>
  );
}
