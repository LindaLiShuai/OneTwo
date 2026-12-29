"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { setViewTarget } from "@/actions/view";
import { MemberAvatar } from "@/components/family/member-avatar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  GENERATIONS,
  GENERATION_LABELS,
  MODULE_LABELS,
  type FamilyModule,
} from "@/lib/permissions";

export interface TreeMember {
  id: number;
  name: string;
  gender: string | null;
  avatarVersion: number | null;
  generation: number;
  module: string;
  role: string;
  /** 相对当前登录人的称谓（如 父亲 / 姐妹 / 配偶的兄弟 / 我） */
  kinLabel: string;
  /** 年龄展示（如 36 岁 / 8 个月），未知为 null */
  age: string | null;
  isSelf: boolean;
  /** 首页模式：是否为当前正在查看的对象 */
  viewing?: boolean;
  /** 首页模式：今日是否已有记录 */
  todayRecorded?: boolean;
}

function TreeCard({
  m,
  active,
  pending,
  showToday,
  onSelect,
}: {
  m: TreeMember;
  active: boolean;
  pending: boolean;
  showToday: boolean;
  onSelect: (id: number) => void;
}) {
  const meta = [
    m.age,
    MODULE_LABELS[m.module as FamilyModule] ?? m.module,
    m.role === "owner" && !m.isSelf ? "主账号" : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={pending}
      onClick={() => onSelect(m.id)}
      className={cn(
        "flex w-28 shrink-0 cursor-pointer flex-col items-center gap-1 rounded-xl border bg-card px-2 py-2.5 text-center shadow-xs transition-colors disabled:cursor-default",
        active ? "border-primary ring-1 ring-primary/40" : "border-border hover:border-primary/50",
        pending && "opacity-60"
      )}
    >
      <MemberAvatar
        memberId={m.id}
        name={m.name}
        gender={m.gender}
        avatarVersion={m.avatarVersion}
        size="md"
      />
      <span className="w-full truncate text-sm font-medium">{m.name}</span>
      <span
        className={cn(
          "max-w-full truncate rounded px-1.5 py-px text-[11px] leading-4",
          m.isSelf ? "bg-accent text-accent-foreground" : "bg-primary/10 text-primary"
        )}
      >
        {m.kinLabel}
      </span>
      {meta && (
        <span className="w-full truncate text-[10px] leading-4 text-muted-foreground">
          {meta}
        </span>
      )}
      {showToday && (
        <span className="flex items-center gap-1 text-[10px] leading-4">
          <span
            className={cn(
              "size-1.5 shrink-0 rounded-full",
              m.todayRecorded ? "bg-success" : "bg-muted-foreground/40"
            )}
          />
          <span className={m.todayRecorded ? "text-foreground" : "text-muted-foreground"}>
            {m.todayRecorded ? "今日已记录" : "今日未记录"}
          </span>
        </span>
      )}
    </button>
  );
}

/** 族谱树卡片：按辈分分行展示成员卡片 */
export function FamilyTreeCard({
  members,
  activeId,
  pendingId,
  onSelect,
  title,
  caption,
  headerAction,
  footer,
  showStatus,
}: {
  members: TreeMember[];
  activeId: number | null;
  pendingId?: number | null;
  onSelect: (id: number) => void;
  title: ReactNode;
  caption?: ReactNode;
  headerAction?: ReactNode;
  footer?: ReactNode;
  showStatus?: boolean;
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div>
          <CardTitle>{title}</CardTitle>
          {caption && <CardDescription>{caption}</CardDescription>}
        </div>
        {headerAction}
      </CardHeader>
      <CardContent className="space-y-2.5">
        {GENERATIONS.map((g) => {
          const group = members.filter((m) => m.generation === g);
          if (group.length === 0) return null;
          return (
            <div key={g} className="flex items-start gap-2">
              <div className="w-9 shrink-0 pt-3 text-right text-[11px] text-muted-foreground">
                {GENERATION_LABELS[g]}
              </div>
              <div className="flex min-w-0 flex-1 flex-wrap gap-2">
                {group.map((m) => (
                  <TreeCard
                    key={m.id}
                    m={m}
                    active={m.id === activeId}
                    pending={pendingId === m.id}
                    showToday={!!showStatus}
                    onSelect={onSelect}
                  />
                ))}
              </div>
            </div>
          );
        })}
        {footer}
      </CardContent>
    </Card>
  );
}

/** 首页族谱树：点击卡片切换当前查看的成员，下方今日概览随之刷新 */
export function HomeFamilyTree({ members }: { members: TreeMember[] }) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const activeId = members.find((m) => m.viewing)?.id ?? null;

  function pick(id: number) {
    if (pending) return;
    const target = members.find((m) => m.id === id);
    if (target?.viewing) return;
    setPendingId(id);
    startTransition(async () => {
      await setViewTarget(id);
      router.refresh();
      setPendingId(null);
    });
  }

  return (
    <FamilyTreeCard
      members={members}
      activeId={activeId}
      pendingId={pendingId}
      onSelect={pick}
      title="家族树"
      caption="称谓以你（当前登录人）为基准；点击卡片切换要查看的成员，下方展示 TA 的今日概览"
      footer={
        <p className="pt-1 text-xs text-muted-foreground">
          想看谁就点谁：卡片高亮的成员即下方正在查看的对象。
        </p>
      }
      showStatus
    />
  );
}
