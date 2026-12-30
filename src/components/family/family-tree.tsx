"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { Cake, Lock } from "lucide-react";
import { MemberAvatar } from "@/components/family/member-avatar";
import { ViewTargetLink } from "@/components/family/view-target-link";
import type { MemberBirthdayInfo } from "@/lib/birthday";
import { recordStatusLabel } from "@/lib/metrics";
import { cn } from "@/lib/utils";
import { GENERATION_LABELS } from "@/lib/permissions";
import {
  buildConnectorPaths,
  buildTreeLayout,
  moveHorizontal,
  moveVertical,
  TREE_CARD_WIDTH,
  type TreeMemberNode,
  type TreeRect,
} from "@/lib/tree";

export interface TreeMember {
  id: number;
  name: string;
  gender: string | null;
  avatarVersion: number | null;
  generation: number;
  module: string;
  enabledMetrics: string[];
  role: string;
  /** 相对主账号的关系称谓 */
  relation: string;
  fatherMemberId: number | null;
  motherMemberId: number | null;
  spouseMemberId: number | null;
  /** 相对当前登录人的称谓（如 父亲 / 姐妹 / 配偶的兄弟 / 我） */
  kinLabel: string;
  /** 年龄展示（如 36 岁 / 8 个月），未知为 null */
  age: string | null;
  isSelf: boolean;
  /** 当前登录人是否有权查看该成员的记录（无权时卡片仅展示基础身份信息） */
  canView: boolean;
  /** 家族树首页：今日是否已有记录 */
  todayRecorded?: boolean;
  /** 家族树首页：阳历/农历生日与倒计时（服务端按今天计算） */
  birthday?: MemberBirthdayInfo | null;
}

function toNode(m: TreeMember): TreeMemberNode {
  return {
    id: m.id,
    relation: m.relation,
    generation: m.generation,
    gender: m.gender,
    role: m.role,
    fatherMemberId: m.fatherMemberId,
    motherMemberId: m.motherMemberId,
    spouseMemberId: m.spouseMemberId,
  };
}

/* ---------------------------- 家族树（带连线 + 键盘聚焦） ---------------------------- */

function countdownLabel(daysLeft: number): string {
  return daysLeft === 0 ? "今天生日" : `还有 ${daysLeft} 天`;
}

function GraphCard({
  m,
  focused,
  highlighted,
  onOpenMenu,
}: {
  m: TreeMember;
  focused: boolean;
  highlighted: boolean;
  onOpenMenu?: (clientX: number, clientY: number) => void;
}) {
  const [flipped, setFlipped] = useState(false);
  const longPressTimer = useRef<number | null>(null);
  const longPressResetTimer = useRef<number | null>(null);
  const startPos = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggered = useRef(false);

  useEffect(() => {
    return () => {
      if (longPressTimer.current != null) window.clearTimeout(longPressTimer.current);
      if (longPressResetTimer.current != null) {
        window.clearTimeout(longPressResetTimer.current);
      }
    };
  }, []);

  function clearLongPressTimer() {
    if (longPressTimer.current != null) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
    startPos.current = null;
  }

  function handlePointerDown(e: PointerEvent<HTMLAnchorElement>) {
    if (!onOpenMenu || e.pointerType === "mouse") return;
    if ((e.target as HTMLElement).closest?.("[data-flip]")) return;
    clearLongPressTimer();
    startPos.current = { x: e.clientX, y: e.clientY };
    const { clientX, clientY } = e;
    longPressTimer.current = window.setTimeout(() => {
      longPressTimer.current = null;
      longPressTriggered.current = true;
      onOpenMenu(clientX, clientY);
      if (longPressResetTimer.current != null) {
        window.clearTimeout(longPressResetTimer.current);
      }
      longPressResetTimer.current = window.setTimeout(() => {
        longPressTriggered.current = false;
      }, 1200);
    }, 500);
  }

  function handlePointerMove(e: PointerEvent<HTMLAnchorElement>) {
    if (!startPos.current) return;
    if (Math.hypot(e.clientX - startPos.current.x, e.clientY - startPos.current.y) > 10) {
      clearLongPressTimer();
    }
  }

  function handlePointerEnd() {
    clearLongPressTimer();
  }

  function handleClickCapture(e: MouseEvent<HTMLAnchorElement>) {
    if (!longPressTriggered.current) return;
    longPressTriggered.current = false;
    e.preventDefault();
    e.stopPropagation();
  }

  function handleContextMenu(e: MouseEvent<HTMLAnchorElement>) {
    if (!onOpenMenu) return;
    if ((e.target as HTMLElement).closest?.("[data-flip]")) return;
    e.preventDefault();
    e.stopPropagation();
    clearLongPressTimer();
    onOpenMenu(e.clientX, e.clientY);
  }

  const statusLabel = recordStatusLabel({
    module: m.module,
    enabledMetrics: m.enabledMetrics,
  });
  const canView = m.canView;
  const unconfigured = canView && statusLabel === "未设置";
  const meta = [
    m.age,
    canView ? statusLabel : null,
    m.role === "owner" && !m.isSelf ? "主账号" : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const solar = m.birthday?.solar ?? null;
  const lunar = m.birthday?.lunar ?? null;
  const hasBirthday = !!(solar || lunar);
  const cardClassName = cn(
    "relative z-10 block w-full cursor-pointer select-none rounded-xl border bg-card shadow-xs transition-shadow [-webkit-touch-callout:none] [perspective:800px]",
    focused
      ? "border-primary ring-2 ring-primary/70 ring-offset-2 ring-offset-background"
      : highlighted
        ? "border-success ring-2 ring-success/60 ring-offset-2 ring-offset-background"
        : "border-border hover:border-primary/50"
  );
  const cardBody = (
    <div
      className={cn(
        "relative w-full transition-transform duration-500 [transform-style:preserve-3d] motion-reduce:transition-none",
        flipped && "[transform:rotateY(180deg)]"
      )}
    >
      <div className="flex flex-col items-center gap-1 rounded-xl px-2 py-2.5 text-center [backface-visibility:hidden]">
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
        <span className="h-4 w-full truncate text-[10px] leading-4 text-muted-foreground">
          {meta || "\u00A0"}
        </span>
        <span className="flex items-center gap-1 text-[10px] leading-4">
          {canView ? (
            <>
              <span
                className={cn(
                  "size-1.5 shrink-0 rounded-full",
                  !unconfigured && m.todayRecorded ? "bg-success" : "bg-muted-foreground/40"
                )}
              />
              <span
                className={
                  !unconfigured && m.todayRecorded ? "text-foreground" : "text-muted-foreground"
                }
              >
                {unconfigured ? "未设置记录项目" : m.todayRecorded ? "今日已记录" : "今日未记录"}
              </span>
            </>
          ) : (
            <>
              <Lock className="size-2.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="text-muted-foreground">仅本人可见</span>
            </>
          )}
        </span>
      </div>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-xl bg-card px-2 py-2 text-center [backface-visibility:hidden] [transform:rotateY(180deg)]">
        {hasBirthday ? (
          <>
            <div className="w-full">
              <p className="text-[10px] leading-4 text-muted-foreground">阳历生日</p>
              <p className="text-xs font-medium leading-4">
                {solar ? solar.label : "未填写"}
              </p>
              <p
                className={cn(
                  "text-[11px] leading-4",
                  solar?.daysLeft === 0 ? "font-medium text-primary" : "text-muted-foreground"
                )}
              >
                {solar ? countdownLabel(solar.daysLeft) : "—"}
              </p>
            </div>
            <div className="my-0.5 h-px w-10 bg-border" />
            <div className="w-full">
              <p className="text-[10px] leading-4 text-muted-foreground">农历生日</p>
              <p className="text-xs font-medium leading-4">
                {lunar ? lunar.label : "未填写"}
              </p>
              <p
                className={cn(
                  "text-[11px] leading-4",
                  lunar?.daysLeft === 0 ? "font-medium text-primary" : "text-muted-foreground"
                )}
              >
                {lunar ? countdownLabel(lunar.daysLeft) : "—"}
              </p>
            </div>
          </>
        ) : (
          <p className="text-xs text-muted-foreground">未填写生日</p>
        )}
      </div>
    </div>
  );
  return (
    <div className="relative shrink-0" style={{ width: TREE_CARD_WIDTH }}>
      <ViewTargetLink
        memberId={m.id}
        id={`tree-node-${m.id}`}
        data-mid={m.id}
        role="treeitem"
        aria-selected={focused}
        tabIndex={-1}
        className={cardClassName}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onPointerLeave={handlePointerEnd}
        onClickCapture={handleClickCapture}
        onContextMenu={handleContextMenu}
      >
        {cardBody}
      </ViewTargetLink>
      <button
        type="button"
        data-flip={m.id}
        aria-label={flipped ? `将「${m.name}」的卡片翻回正面` : `翻转「${m.name}」的卡片查看生日`}
        aria-pressed={flipped}
        title={flipped ? "翻回正面" : "翻转查看生日"}
        onClick={() => setFlipped((v) => !v)}
        className={cn(
          "absolute right-1.5 top-1.5 z-20 flex size-5 cursor-pointer items-center justify-center rounded-full border border-border bg-background/95 text-muted-foreground shadow-xs transition-colors hover:border-primary/50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
          flipped && "border-primary/50 bg-primary/10 text-primary"
        )}
      >
        <Cake className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * 家族树：按辈分分行，成员卡片之间用线条连接。
 * 默认聚焦登录成员；←/→ 同辈循环，↑/↓ 优先沿父母/子女边移动（无对应边时退到相邻辈分横向最近成员）；
 * Enter 或点击进入成员主页；右键（触屏长按）或 Shift+F10 由主账号打开成员操作菜单。
 */
export function FamilyTreeGraph({
  members,
  highlightId = null,
  onMemberContextMenu,
}: {
  members: TreeMember[];
  highlightId?: number | null;
  onMemberContextMenu?: (memberId: number, clientX: number, clientY: number) => void;
}) {
  const nodes = useMemo(() => members.map(toNode), [members]);
  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const selfId = useMemo(
    () => members.find((m) => m.isSelf)?.id ?? members[0]?.id ?? null,
    [members]
  );
  const layout = useMemo(() => buildTreeLayout(nodes, selfId), [nodes, selfId]);
  const [focusedId, setFocusedId] = useState<number | null>(null);
  const [seenHighlight, setSeenHighlight] = useState<number | null>(highlightId);
  if (highlightId !== seenHighlight) {
    setSeenHighlight(highlightId);
    if (highlightId != null && byId.has(highlightId)) {
      setFocusedId(highlightId);
    }
  }
  const activeId =
    focusedId != null && byId.has(focusedId)
      ? focusedId
      : selfId;

  const canvasRef = useRef<HTMLDivElement>(null);
  const [rects, setRects] = useState<Map<number, TreeRect>>(new Map());

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    const measure = () => {
      if (disposed) return;
      const base = canvas.getBoundingClientRect();
      const next = new Map<number, TreeRect>();
      canvas.querySelectorAll<HTMLElement>("[data-mid]").forEach((el) => {
        const id = Number(el.dataset.mid);
        if (!Number.isInteger(id)) return;
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) return;
        next.set(id, {
          left: r.left - base.left,
          top: r.top - base.top,
          right: r.right - base.left,
          bottom: r.bottom - base.top,
          width: r.width,
          height: r.height,
        });
      });
      setRects(next);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(canvas);
    window.addEventListener("resize", measure);
    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(measure);
    }
    return () => {
      disposed = true;
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [members]);

  const connectors = useMemo(() => buildConnectorPaths(nodes, rects), [nodes, rects]);

  useEffect(() => {
    if (activeId == null) return;
    document
      .getElementById(`tree-node-${activeId}`)
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeId]);

  useEffect(() => {
    if (highlightId == null || !byId.has(highlightId)) return;
    document
      .getElementById(`tree-node-${highlightId}`)
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [highlightId, byId]);

  function handleKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (activeId == null) return;
    const target = e.target as HTMLElement | null;
    const onFlipButton = !!target?.closest?.("[data-flip]");
    if (onFlipButton && (e.key === "Enter" || e.key === " ")) return;
    if (
      (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) &&
      onMemberContextMenu
    ) {
      e.preventDefault();
      const rect = document.getElementById(`tree-node-${activeId}`)?.getBoundingClientRect();
      onMemberContextMenu(
        activeId,
        rect ? rect.left + rect.width / 2 : 0,
        rect ? rect.bottom + 4 : 0
      );
      return;
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      const next = moveHorizontal(layout, activeId, e.key === "ArrowLeft" ? -1 : 1);
      if (next != null) {
        e.preventDefault();
        setFocusedId(next);
      }
      return;
    }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const next = moveVertical(nodes, layout, activeId, e.key === "ArrowUp" ? -1 : 1);
      if (next != null) {
        e.preventDefault();
        setFocusedId(next);
      }
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      document.getElementById(`tree-node-${activeId}`)?.click();
    }
  }

  if (members.length === 0) return null;

  return (
    <div className="w-full">
      <div
        role="tree"
        aria-label="家族树"
        tabIndex={0}
        aria-activedescendant={activeId != null ? `tree-node-${activeId}` : undefined}
        onKeyDown={handleKeyDown}
        className="overflow-x-auto rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <div ref={canvasRef} className="relative mx-auto w-max pt-3 pb-6 pl-1 pr-2">
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
            aria-hidden="true"
          >
            <g
              className="fill-none stroke-primary/45"
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {connectors.parentPaths.map((d, i) => (
                <path key={`p-${i}`} d={d} />
              ))}
              {connectors.spousePaths.map((d, i) => (
                <path key={`s-${i}`} d={d} />
              ))}
            </g>
            <g
              className="fill-none stroke-muted-foreground/55"
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeDasharray="3 3"
            >
              {connectors.orphanPaths.map((d, i) => (
                <path key={`o-${i}`} d={d} />
              ))}
            </g>
          </svg>
          {layout.rows.map((row) => {
            const first = row.items[0];
            if (!first) return null;
            const lead = Math.max(0, first.x - TREE_CARD_WIDTH / 2);
            return (
              <div key={row.generation} className="mb-10 flex items-start gap-2 last:mb-0">
                <div className="w-9 shrink-0 pt-3 text-right text-[11px] text-muted-foreground">
                  {GENERATION_LABELS[row.generation] ?? row.generation}
                </div>
                <div className="flex items-start">
                  {row.items.map((item, i) => {
                    const m = byId.get(item.id);
                    if (!m) return null;
                    const marginLeft =
                      i === 0
                        ? lead
                        : Math.max(0, item.x - row.items[i - 1].x - TREE_CARD_WIDTH);
                    return (
                      <div key={item.id} className="shrink-0" style={{ marginLeft }}>
                        <GraphCard
                          m={m}
                          focused={item.id === activeId}
                          highlighted={item.id === highlightId}
                          onOpenMenu={
                            onMemberContextMenu
                              ? (x, y) => onMemberContextMenu(m.id, x, y)
                              : undefined
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="mt-1 text-center text-[11px] text-muted-foreground">
        实线为父母/配偶关系，虚线为暂未填写父母信息的成员
      </p>
    </div>
  );
}
