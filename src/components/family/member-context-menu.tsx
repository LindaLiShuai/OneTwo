"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ArrowRight, Pencil } from "lucide-react";
import type { TreeMember } from "@/components/family/family-tree";
import { GENERATION_LABELS } from "@/lib/permissions";
import {
  RELATIVE_GROUPS,
  relativeDisabledReason,
  type RelativeType,
} from "@/lib/relatives";
import { cn } from "@/lib/utils";
import type { TreeMemberNode } from "@/lib/tree";

/** 家族树成员右键菜单（主账号）：按辈分分组添加直系亲属，或管理/进入成员 */
export function MemberContextMenu({
  anchor,
  members,
  x,
  y,
  onSelectRelative,
  onManage,
  onEnter,
  onClose,
}: {
  anchor: TreeMember;
  members: TreeMember[];
  x: number;
  y: number;
  onSelectRelative: (type: RelativeType) => void;
  onManage: () => void;
  onEnter: () => void;
  onClose: () => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  const nodes: TreeMemberNode[] = useMemo(
    () =>
      members.map((m) => ({
        id: m.id,
        relation: m.relation,
        generation: m.generation,
        gender: m.gender,
        role: m.role,
        fatherMemberId: m.fatherMemberId,
        motherMemberId: m.motherMemberId,
        spouseMemberId: m.spouseMemberId,
      })),
    [members]
  );

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const margin = 8;
    setPos({
      left: Math.max(margin, Math.min(x, window.innerWidth - width - margin)),
      top: Math.max(margin, Math.min(y, window.innerHeight - height - margin)),
    });
  }, [x, y, anchor.id]);

  useEffect(() => {
    const first = menuRef.current?.querySelector<HTMLButtonElement>(
      'button[role="menuitem"]:not(:disabled)'
    );
    first?.focus();
  }, []);

  useEffect(() => {
    function handlePointerDown(e: PointerEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) onClose();
    }
    function handleKey(e: globalThis.KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }
    function handleViewportChange() {
      onClose();
    }
    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleKey);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [onClose]);

  function handleMenuKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Tab") {
      onClose();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>(
        'button[role="menuitem"]:not(:disabled)'
      ) ?? []
    );
    if (items.length === 0) return;
    e.preventDefault();
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    let next = 0;
    if (e.key === "ArrowDown") next = idx < 0 ? 0 : (idx + 1) % items.length;
    else if (e.key === "ArrowUp") next = idx <= 0 ? items.length - 1 : idx - 1;
    else if (e.key === "End") next = items.length - 1;
    items[next]?.focus();
  }

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`成员操作：${anchor.name}`}
      onKeyDown={handleMenuKeyDown}
      style={{ left: pos.left, top: pos.top }}
      className="fixed z-50 max-h-[calc(100vh-16px)] w-64 overflow-y-auto rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg"
    >
      <div className="px-2.5 pb-1.5 pt-1">
        <p className="text-xs font-medium text-foreground">
          为「{anchor.name}」添加直系亲属
        </p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          {anchor.kinLabel} · {GENERATION_LABELS[anchor.generation] ?? `${anchor.generation} 辈`}
        </p>
      </div>

      {RELATIVE_GROUPS.map((group, gi) => (
        <div
          key={group.label}
          role="group"
          aria-label={group.label}
          className={cn(gi > 0 && "mt-1 border-t border-border/70 pt-1")}
        >
          <p className="px-2.5 pb-0.5 pt-1 text-[11px] font-medium text-muted-foreground">
            {group.label}
          </p>
          {group.items.map((opt) => {
            const disabledReason = relativeDisabledReason(anchor, opt.type, nodes);
            return (
              <button
                key={opt.type}
                type="button"
                role="menuitem"
                disabled={disabledReason != null}
                onClick={() => onSelectRelative(opt.type)}
                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm outline-none transition-colors hover:bg-muted focus-visible:bg-muted disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
              >
                <span>添加{opt.label}</span>
                {disabledReason && (
                  <span className="shrink-0 text-[11px] text-muted-foreground">
                    {disabledReason}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ))}

      <div className="mt-1 border-t border-border/70 pt-1">
        <button
          type="button"
          role="menuitem"
          onClick={onManage}
          className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm outline-none transition-colors hover:bg-muted focus-visible:bg-muted"
        >
          <Pencil className="size-3.5 text-muted-foreground" aria-hidden="true" />
          管理该成员
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={onEnter}
          className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm outline-none transition-colors hover:bg-muted focus-visible:bg-muted"
        >
          <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
          进入成员主页
        </button>
      </div>
    </div>
  );
}
