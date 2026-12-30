"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { HeartPulse } from "lucide-react";
import { switchView } from "@/actions/view";
import { AddRelativeDialog } from "@/components/family/add-relative-dialog";
import { FamilyTreeGraph, type TreeMember } from "@/components/family/family-tree";
import { MemberContextMenu } from "@/components/family/member-context-menu";
import { MemberPanelDialog } from "@/components/family/member-management";
import { ViewTargetLink } from "@/components/family/view-target-link";
import { buttonVariants } from "@/components/ui/button";
import type { FamilyMemberView } from "@/lib/agg";
import type { RelativeType } from "@/lib/relatives";
import { cn } from "@/lib/utils";

export function HomeFamilyTree({
  members,
  manageMembers,
  viewerMemberId,
  isOwner,
  today,
}: {
  members: TreeMember[];
  manageMembers: FamilyMemberView[];
  viewerMemberId: number;
  isOwner: boolean;
  today: string;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [menu, setMenu] = useState<{ memberId: number; x: number; y: number } | null>(null);
  const [addTarget, setAddTarget] = useState<{ anchorId: number; type: RelativeType } | null>(
    null
  );
  const [manageId, setManageId] = useState<number | null>(null);
  const [highlightId, setHighlightId] = useState<number | null>(null);

  const closeMenu = useCallback(() => setMenu(null), []);
  const closeAdd = useCallback(() => setAddTarget(null), []);
  const closeManage = useCallback(() => setManageId(null), []);

  useEffect(() => {
    if (highlightId == null) return;
    const timer = window.setTimeout(() => setHighlightId(null), 5000);
    return () => window.clearTimeout(timer);
  }, [highlightId]);

  const byId = new Map(members.map((m) => [m.id, m]));
  const menuAnchor = menu ? byId.get(menu.memberId) ?? null : null;
  const addAnchor = addTarget ? byId.get(addTarget.anchorId) ?? null : null;
  const manageTarget = manageId != null ? manageMembers.find((m) => m.id === manageId) ?? null : null;
  const kinLabelById = new Map(members.map((m) => [m.id, m.kinLabel]));

  function handleEnter(memberId: number) {
    setMenu(null);
    startTransition(async () => {
      await switchView(memberId);
    });
  }

  function handleCreated(memberId: number) {
    setAddTarget(null);
    setHighlightId(memberId);
    router.refresh();
  }

  return (
    <div className="relative flex flex-1 flex-col">
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 p-3 sm:p-4">
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-background/85 px-2.5 py-1.5 font-semibold text-primary backdrop-blur">
          <HeartPulse className="size-5" />
          <span>OneTwo手记</span>
        </div>
        <ViewTargetLink
          memberId={viewerMemberId}
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "pointer-events-auto bg-background/90 shadow-xs backdrop-blur"
          )}
        >
          我的主页
        </ViewTargetLink>
      </div>

      <main className="flex flex-1 flex-col justify-center px-3 pb-8 pt-16 sm:px-6 sm:pt-20">
        <FamilyTreeGraph
          members={members}
          highlightId={highlightId}
          onMemberContextMenu={
            isOwner
              ? (memberId, x, y) => setMenu({ memberId, x, y })
              : undefined
          }
        />
      </main>

      <p className="px-4 pb-4 text-center text-[11px] leading-5 text-muted-foreground sm:text-xs">
        {isOwner
          ? "右键成员卡片（触屏长按）可添加直系亲属或管理成员 · 点击卡片进入成员主页 · 方向键移动焦点"
          : "点击卡片进入成员主页 · 方向键移动焦点 · 卡片右上角蛋糕图标可翻转查看生日"}
      </p>

      {menu && menuAnchor && (
        <MemberContextMenu
          key={`${menu.memberId}:${menu.x}:${menu.y}`}
          anchor={menuAnchor}
          members={members}
          x={menu.x}
          y={menu.y}
          onSelectRelative={(type) => {
            setMenu(null);
            setAddTarget({ anchorId: menuAnchor.id, type });
          }}
          onManage={() => {
            setMenu(null);
            setManageId(menuAnchor.id);
          }}
          onEnter={() => handleEnter(menuAnchor.id)}
          onClose={closeMenu}
        />
      )}

      {addTarget && addAnchor && (
        <AddRelativeDialog
          key={`${addAnchor.id}:${addTarget.type}`}
          anchor={addAnchor}
          relativeType={addTarget.type}
          members={manageMembers}
          today={today}
          onClose={closeAdd}
          onCreated={handleCreated}
        />
      )}

      {manageTarget && isOwner && (
        <MemberPanelDialog
          key={manageTarget.id}
          target={manageTarget}
          kinLabel={kinLabelById.get(manageTarget.id) ?? manageTarget.relation}
          members={manageMembers}
          viewerMemberId={viewerMemberId}
          isOwner={isOwner}
          today={today}
          onRemoved={() => {
            setManageId(null);
            router.refresh();
          }}
          onClose={closeManage}
        />
      )}
    </div>
  );
}
