"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Pencil, Save, Settings2 } from "lucide-react";
import { updateRecordSettings } from "@/actions/family";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/field";
import { isValidDateStr } from "@/lib/dates";
import {
  GENERAL_METRICS,
  enabledMetricLabels,
  generalEnabledPermissions,
  getEnabledMetrics,
  type GeneralMetricKey,
} from "@/lib/metrics";
import {
  PERMS,
  permsForModule,
  unionViewerIds,
  type FamilyModule,
  type PermissionKey,
} from "@/lib/permissions";
import { cn } from "@/lib/utils";

const PERM_LABELS: Record<string, string> = Object.fromEntries(
  PERMS.map((p) => [p.key, p.label])
);

interface PermItem {
  key: string;
  label: string;
}

export interface RecordSettingsTarget {
  id: number;
  name: string;
  module: string;
  enabledMetrics: GeneralMetricKey[];
  /** 可见名单（含代记人） */
  viewers: number[];
  grants: Record<string, number[]>;
}

export interface RecordSettingsMember {
  id: number;
  userId: number;
  name: string;
  role: string;
}

function allowedPermItems(
  module: FamilyModule,
  metrics: readonly GeneralMetricKey[]
): PermItem[] {
  if (module === "pregnancy") {
    return permsForModule("pregnancy").map((p) => ({ key: p.key, label: p.label }));
  }
  return generalEnabledPermissions(metrics).map((key: PermissionKey) => ({
    key,
    label: PERM_LABELS[key] ?? key,
  }));
}

function memberLabel(m: RecordSettingsMember, viewerMemberId: number): string {
  const tags: string[] = [];
  if (m.id === viewerMemberId) tags.push("我");
  if (m.role === "owner") tags.push("主账号");
  return tags.length > 0 ? `${m.name}（${tags.join("·")}）` : m.name;
}

/** 成员记录与权限：选择记录模块与常规指标分组，配置可见名单与按项目的代记人 */
export function RecordSettingsCard({
  target,
  members,
  viewerMemberId,
  canEdit,
  today,
  pregnancyLmpDate = null,
  pregnancyNickname = null,
}: {
  target: RecordSettingsTarget;
  members: RecordSettingsMember[];
  viewerMemberId: number;
  canEdit: boolean;
  today: string;
  pregnancyLmpDate?: string | null;
  pregnancyNickname?: string | null;
}) {
  const router = useRouter();
  const targetModule: FamilyModule = target.module === "pregnancy" ? "pregnancy" : "general";
  const targetMetrics = getEnabledMetrics(target);
  const unconfigured = targetModule === "general" && targetMetrics.length === 0;

  const [editing, setEditing] = useState(canEdit && unconfigured);
  const [module, setModule] = useState<FamilyModule>(targetModule);
  const [metrics, setMetrics] = useState<GeneralMetricKey[]>(targetMetrics);
  const [lmp, setLmp] = useState(pregnancyLmpDate ?? "");
  const [nickname, setNickname] = useState(pregnancyNickname ?? "");
  const [viewers, setViewers] = useState<number[]>(() =>
    unionViewerIds(target.viewers, target.grants)
  );
  const [grants, setGrants] = useState<Record<string, number[]>>(() => ({
    ...target.grants,
  }));
  const [pending, startTransition] = useTransition();

  const candidates = useMemo(
    () => members.filter((m) => m.id !== target.id),
    [members, target.id]
  );
  const candidateIds = useMemo(
    () => new Set(candidates.map((c) => c.userId)),
    [candidates]
  );
  const memberByUserId = useMemo(() => {
    const map = new Map<number, RecordSettingsMember>();
    for (const m of members) map.set(m.userId, m);
    return map;
  }, [members]);

  const currentPermItems = allowedPermItems(targetModule, targetMetrics);
  const editPermItems = allowedPermItems(module, metrics);

  const summaryViewers = unionViewerIds(target.viewers, target.grants)
    .map((uid) => memberByUserId.get(uid))
    .filter((m): m is RecordSettingsMember => !!m);

  const summaryGrants = currentPermItems.map((p) => ({
    ...p,
    grantees: Array.from(new Set(target.grants[p.key] ?? []))
      .map((uid) => memberByUserId.get(uid))
      .filter((m): m is RecordSettingsMember => !!m),
  }));

  function openEdit() {
    setModule(targetModule);
    setMetrics(targetMetrics);
    setLmp(pregnancyLmpDate ?? "");
    setNickname(pregnancyNickname ?? "");
    setViewers(unionViewerIds(target.viewers, target.grants));
    setGrants({ ...target.grants });
    setEditing(true);
  }

  function selectModule(next: FamilyModule) {
    if (next === module) return;
    setModule(next);
    if (next === "general" && metrics.length === 0) {
      setMetrics(GENERAL_METRICS.map((m) => m.key));
    }
  }

  function toggleMetric(key: GeneralMetricKey) {
    setMetrics((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }

  function toggleViewer(userId: number) {
    if (viewers.includes(userId)) {
      setViewers((prev) => prev.filter((id) => id !== userId));
      setGrants((prev) => {
        const next: Record<string, number[]> = {};
        for (const [key, ids] of Object.entries(prev)) {
          next[key] = ids.filter((id) => id !== userId);
        }
        return next;
      });
      return;
    }
    setViewers((prev) => (prev.includes(userId) ? prev : [...prev, userId]));
  }

  function toggleGrant(permKey: string, userId: number) {
    const current = grants[permKey] ?? [];
    const adding = !current.includes(userId);
    setGrants((prev) => {
      const cur = prev[permKey] ?? [];
      const next = adding
        ? cur.includes(userId)
          ? cur
          : [...cur, userId]
        : cur.filter((id) => id !== userId);
      return { ...prev, [permKey]: next };
    });
    if (adding) {
      setViewers((prev) => (prev.includes(userId) ? prev : [...prev, userId]));
    }
  }

  function save() {
    if (pending) return;
    if (module === "general" && metrics.length === 0) {
      toast.error("请至少选择一项需要记录的项目");
      return;
    }
    if (module === "pregnancy") {
      if (!isValidDateStr(lmp)) {
        toast.error("请填写有效的末次月经日期");
        return;
      }
      if (lmp > today) {
        toast.error("末次月经日期不能晚于今天");
        return;
      }
    }
    const orderedMetrics = GENERAL_METRICS.map((m) => m.key).filter((k) =>
      metrics.includes(k)
    );
    const viewerPayload = Array.from(new Set(viewers)).filter((id) =>
      candidateIds.has(id)
    );
    const viewerSet = new Set(viewerPayload);
    const grantPayload: Record<string, number[]> = {};
    for (const p of editPermItems) {
      const ids = Array.from(new Set(grants[p.key] ?? [])).filter(
        (id) => viewerSet.has(id) && candidateIds.has(id)
      );
      if (ids.length > 0) grantPayload[p.key] = ids;
    }
    startTransition(async () => {
      const res = await updateRecordSettings(target.id, {
        module,
        enabledMetrics: module === "general" ? orderedMetrics : [],
        lmpDate: module === "pregnancy" ? lmp : undefined,
        nickname: module === "pregnancy" ? nickname : undefined,
        viewers: viewerPayload,
        grants: grantPayload,
      });
      if (res.ok) {
        toast.success(res.message ?? "记录与权限已保存");
        setEditing(false);
        router.refresh();
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-1.5">
              <Settings2 className="size-4 text-primary" />
              记录与权限
            </CardTitle>
            <CardDescription>
              选择 {target.name} 需要记录的项目，并配置可见与代记权限；记录默认仅本人可见、可写
            </CardDescription>
          </div>
          {canEdit && !editing && (
            <Button
              size="sm"
              variant={unconfigured ? "default" : "outline"}
              onClick={openEdit}
            >
              <Pencil className="size-3.5" />
              {unconfigured ? "设置记录与权限" : "修改记录与权限"}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {!editing ? (
          <>
            {unconfigured ? (
              <div className="space-y-1.5">
                <Badge variant="outline">未设置记录项目</Badge>
                <p className="text-sm text-muted-foreground">
                  {target.name} 尚未选择需要记录的项目，暂不能记录指标或用药。
                  {canEdit
                    ? "点击右上角「设置记录与权限」选择需要记录的项目与权限。"
                    : `请由 ${target.name} 本人或主账号设置记录项目与权限。`}
                </p>
              </div>
            ) : targetModule === "pregnancy" ? (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="accent">孕期手记</Badge>
                  <span className="text-sm text-muted-foreground">
                    已启用孕期记录（孕周、产检、每日指标、菜单与总结等）
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">常规记录</Badge>
                <span className="text-sm text-muted-foreground">
                  已启用：{enabledMetricLabels(targetMetrics).join("、")}
                </span>
              </div>
            )}

            {!unconfigured && (
              <div className="space-y-2.5 border-t border-border/70 pt-3">
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">可见权限</p>
                  <div className="flex flex-wrap items-center gap-1.5 text-sm">
                    {summaryViewers.length > 0 ? (
                      summaryViewers.map((g) => (
                        <Badge key={g.userId} variant="secondary">
                          {memberLabel(g, viewerMemberId)}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs text-muted-foreground">仅本人可见</span>
                    )}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">
                    代记权限（可写）
                  </p>
                  <div className="space-y-1.5 text-sm">
                    {summaryGrants.map((p) => (
                      <div key={p.key} className="flex flex-wrap items-center gap-2">
                        <span className="w-20 shrink-0 text-muted-foreground">{p.label}</span>
                        {p.grantees.length > 0 ? (
                          p.grantees.map((g) => (
                            <Badge key={g.userId} variant="secondary">
                              {memberLabel(g, viewerMemberId)}
                            </Badge>
                          ))
                        ) : (
                          <span className="text-xs text-muted-foreground">仅本人可写</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  记录默认仅本人可见、可写；被授予可见权限的成员可查看全部已启用记录，被授予代记权限的成员可代记对应项目（可写自动包含可见）。
                  {!canEdit && `记录与权限由 ${target.name} 本人或主账号调整。`}
                </p>
              </div>
            )}
          </>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>记录模块</Label>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="记录模块">
                <button
                  type="button"
                  aria-pressed={module === "general"}
                  disabled={pending}
                  onClick={() => selectModule("general")}
                  className={cn(
                    "flex cursor-pointer flex-col items-start gap-0.5 rounded-lg border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                    module === "general"
                      ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                      : "border-border bg-card hover:bg-muted/50"
                  )}
                >
                  <span className="text-sm font-medium">常规记录</span>
                  <span className="text-[11px] leading-4 text-muted-foreground">
                    从 8 组项目中按需选择指标与用药
                  </span>
                </button>
                <button
                  type="button"
                  aria-pressed={module === "pregnancy"}
                  disabled={pending}
                  onClick={() => selectModule("pregnancy")}
                  className={cn(
                    "flex cursor-pointer flex-col items-start gap-0.5 rounded-lg border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                    module === "pregnancy"
                      ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                      : "border-border bg-card hover:bg-muted/50"
                  )}
                >
                  <span className="text-sm font-medium">孕期手记</span>
                  <span className="text-[11px] leading-4 text-muted-foreground">
                    孕周、产检、每日指标、菜单与总结
                  </span>
                </button>
              </div>
            </div>

            {module === "general" ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label>需要记录的项目（至少选择一项）</Label>
                  <div className="flex items-center gap-1 text-xs">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => setMetrics([...GENERAL_METRICS.map((m) => m.key)])}
                      className="cursor-pointer rounded px-1.5 py-0.5 text-primary hover:bg-primary/10 disabled:opacity-50"
                    >
                      全选
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => setMetrics([])}
                      className="cursor-pointer rounded px-1.5 py-0.5 text-muted-foreground hover:bg-muted disabled:opacity-50"
                    >
                      清空
                    </button>
                  </div>
                </div>
                <div
                  className="grid gap-2 sm:grid-cols-2"
                  role="group"
                  aria-label="常规记录项目"
                >
                  {GENERAL_METRICS.map((m) => {
                    const active = metrics.includes(m.key);
                    return (
                      <button
                        key={m.key}
                        type="button"
                        aria-pressed={active}
                        disabled={pending}
                        onClick={() => toggleMetric(m.key)}
                        className={cn(
                          "flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                          active
                            ? "border-primary bg-primary/5"
                            : "border-border bg-card hover:bg-muted/50"
                        )}
                      >
                        <span
                          className={cn(
                            "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border",
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-input bg-card"
                          )}
                        >
                          {active && <Check className="size-3" aria-hidden="true" />}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-medium">{m.label}</span>
                          <span className="block text-[11px] leading-4 text-muted-foreground">
                            {m.description}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                {metrics.length === 0 && (
                  <p className="text-xs text-destructive">请至少选择一项需要记录的项目</p>
                )}
              </div>
            ) : (
              <div className="grid gap-3 rounded-lg border border-border/70 bg-muted/30 p-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="rs-lmp">末次月经第一天（必填）</Label>
                  <Input
                    id="rs-lmp"
                    type="date"
                    max={today}
                    value={lmp}
                    disabled={pending}
                    onChange={(e) => setLmp(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rs-nickname">宝宝小名（可选）</Label>
                  <Input
                    id="rs-nickname"
                    value={nickname}
                    maxLength={20}
                    placeholder="宝宝"
                    disabled={pending}
                    onChange={(e) => setNickname(e.target.value)}
                  />
                </div>
                {!pregnancyLmpDate && (
                  <p className="text-xs text-muted-foreground sm:col-span-2">
                    首次切换到孕期手记时，填写末次月经日期即可建立孕期档案。
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2.5 border-t border-border/70 pt-3">
              <div>
                <h4 className="text-sm font-medium">可见权限（可选）</h4>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {target.name} 的记录默认仅本人可见；勾选家庭成员后，对方可查看全部已启用记录（只读）。
                </p>
              </div>
              {candidates.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
                  暂无其他家庭成员可授权。可在家族树中右键（触屏长按）成员卡片添加更多成员。
                </p>
              ) : (
                <div
                  className="flex flex-wrap gap-1.5"
                  role="group"
                  aria-label="可见权限"
                >
                  {candidates.map((c) => {
                    const active = viewers.includes(c.userId);
                    return (
                      <button
                        key={c.userId}
                        type="button"
                        aria-pressed={active}
                        disabled={pending}
                        onClick={() => toggleViewer(c.userId)}
                        className={cn(
                          "cursor-pointer rounded-full border px-2.5 py-1 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-card text-muted-foreground hover:bg-muted"
                        )}
                      >
                        {memberLabel(c, viewerMemberId)}
                        {active ? " · 可见" : ""}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {candidates.length > 0 && (
              <div className="space-y-2.5 border-t border-border/70 pt-3">
                <div>
                  <h4 className="text-sm font-medium">代记权限（可写，可选）</h4>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {target.name} 的记录默认仅本人可写；勾选后对方可代记对应项目，并自动获得可见权限。取消可见会同时收回对应代记权限；未启用的项目不会保留代记授权。
                  </p>
                </div>
                {module === "general" && metrics.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
                    先选择至少一项记录项目，再设置代记人。
                  </p>
                ) : (
                  <div className="space-y-2" role="group" aria-label="代记权限">
                    {editPermItems.map((p) => {
                      const ids = grants[p.key] ?? [];
                      return (
                        <div
                          key={p.key}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2"
                        >
                          <span className="text-sm">{p.label}</span>
                          <div className="flex flex-wrap gap-1.5">
                            {candidates.map((c) => {
                              const active = ids.includes(c.userId);
                              return (
                                <button
                                  key={c.userId}
                                  type="button"
                                  aria-pressed={active}
                                  disabled={pending}
                                  onClick={() => toggleGrant(p.key, c.userId)}
                                  className={cn(
                                    "cursor-pointer rounded-full border px-2.5 py-1 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                                    active
                                      ? "border-primary bg-primary text-primary-foreground"
                                      : "border-border bg-card text-muted-foreground hover:bg-muted"
                                  )}
                                >
                                  {memberLabel(c, viewerMemberId)}
                                  {active ? " · 可代记" : ""}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
              <Button onClick={save} disabled={pending}>
                <Save className="size-4" />
                {pending ? "保存中…" : "保存记录与权限"}
              </Button>
              <Button
                variant="ghost"
                onClick={() => setEditing(false)}
                disabled={pending}
              >
                取消
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
