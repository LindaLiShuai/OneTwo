"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { KeyRound, Pencil, Plus, ShieldCheck, Trash2, UserPlus } from "lucide-react";
import {
  createMember,
  removeMember,
  resetMemberPassword,
  setMemberGrants,
  updateMember,
} from "@/actions/family";
import { switchView } from "@/actions/view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { isValidDateStr } from "@/lib/dates";
import {
  GENERATIONS,
  GENERATION_LABELS,
  MODULE_LABELS,
  RELATIONS,
  permsForModule,
  type FamilyModule,
} from "@/lib/permissions";
import type { FamilyMemberView } from "@/lib/agg";

function relationGeneration(relation: string): number {
  const found = RELATIONS.find((r) => r.label === relation);
  return found ? found.generation : 0;
}

function ModuleBadge({ module }: { module: string }) {
  return (
    <Badge variant={module === "pregnancy" ? "accent" : "secondary"}>
      {MODULE_LABELS[module as FamilyModule] ?? module}
    </Badge>
  );
}

/* ---------------------------- 添加成员（主账号） ---------------------------- */

function CreateMemberForm({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [relation, setRelation] = useState("父亲");
  const [module, setModule] = useState<FamilyModule>("general");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [lmpDate, setLmpDate] = useState("");
  const [nickname, setNickname] = useState("");
  const [pending, startTransition] = useTransition();

  function handleSubmit() {
    if (!name.trim()) {
      toast.error("请填写称呼");
      return;
    }
    if (password.length < 8) {
      toast.error("初始密码至少 8 位");
      return;
    }
    if (module === "pregnancy" && !isValidDateStr(lmpDate)) {
      toast.error("请填写有效的末次月经日期");
      return;
    }
    startTransition(async () => {
      const res = await createMember({
        name,
        relation,
        generation: relationGeneration(relation),
        module,
        identifier,
        password,
        lmpDate: module === "pregnancy" ? lmpDate : undefined,
        nickname: module === "pregnancy" ? nickname : undefined,
      });
      if (res.ok) {
        toast.success(res.message ?? "已添加");
        onDone();
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <Card className="border-primary/30">
      <CardHeader>
        <CardTitle>添加家庭成员</CardTitle>
        <CardDescription>
          成员账号由主账号直接创建，登录账号支持手机号 / 身份证号 / 邮箱
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="cm-name">称呼</Label>
            <Input
              id="cm-name"
              value={name}
              maxLength={20}
              placeholder="如：妈妈 / 爸爸 / 小雅"
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cm-relation">关系（决定在族谱中的位置）</Label>
            <Select
              id="cm-relation"
              value={relation}
              onChange={(e) => setRelation(e.target.value)}
            >
              {RELATIONS.map((r) => (
                <option key={r.label} value={r.label}>
                  {r.label}（{GENERATION_LABELS[r.generation]}）
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cm-module">使用的模块</Label>
            <Select
              id="cm-module"
              value={module}
              onChange={(e) => setModule(e.target.value === "pregnancy" ? "pregnancy" : "general")}
            >
              <option value="general">常规指标（体重、血压、血糖、心率、体温、血氧、睡眠 + 用药记录）</option>
              <option value="pregnancy">孕期手记（准妈妈全套功能）</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cm-identifier">登录账号（手机号 / 身份证号 / 邮箱）</Label>
            <Input
              id="cm-identifier"
              value={identifier}
              maxLength={100}
              autoComplete="off"
              placeholder="手机号 / 身份证号 / 邮箱"
              onChange={(e) => setIdentifier(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cm-password">初始密码（至少 8 位）</Label>
            <Input
              id="cm-password"
              type="text"
              value={password}
              autoComplete="off"
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        </div>

        {module === "pregnancy" && (
          <div className="grid gap-3 rounded-lg border border-border bg-muted/40 p-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cm-lmp">末次月经第一天</Label>
              <Input
                id="cm-lmp"
                type="date"
                value={lmpDate}
                onChange={(e) => setLmpDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cm-nickname">宝宝小名（可选）</Label>
              <Input
                id="cm-nickname"
                value={nickname}
                maxLength={20}
                placeholder="宝宝"
                onChange={(e) => setNickname(e.target.value)}
              />
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          <Button onClick={handleSubmit} disabled={pending}>
            <UserPlus className="size-4" />
            {pending ? "创建中…" : "创建成员账号"}
          </Button>
          <Button variant="ghost" onClick={onDone} disabled={pending}>
            取消
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/* ---------------------------- 代记权限编辑 ---------------------------- */

function GrantsEditor({
  target,
  candidates,
  viewerMemberId,
}: {
  target: FamilyMemberView;
  candidates: FamilyMemberView[];
  viewerMemberId: number;
}) {
  const [grants, setGrants] = useState<Record<string, number[]>>(target.grants);
  const [pendingPerm, setPendingPerm] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const perms = permsForModule(target.module as FamilyModule);

  function toggle(permKey: string, granteeUserId: number) {
    if (pending) return;
    const current = grants[permKey] ?? [];
    const next = current.includes(granteeUserId)
      ? current.filter((id) => id !== granteeUserId)
      : [...current, granteeUserId];
    const prev = grants;
    setGrants({ ...grants, [permKey]: next });
    setPendingPerm(permKey);
    startTransition(async () => {
      const res = await setMemberGrants(target.id, permKey, next);
      setPendingPerm(null);
      if (!res.ok) {
        setGrants(prev);
        toast.error(res.error);
      }
    });
  }

  return (
    <div className="space-y-3">
      <div>
        <h4 className="text-sm font-medium">代记权限</h4>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {target.name}的数据默认只能自己记录；勾选其他家庭成员后，对方可代记对应项目。所有人均可查看全部数据，主账号默认可编辑全部数据。
        </p>
      </div>
      {candidates.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
          暂无其他家庭成员可授权。等主账号在「家庭」中添加更多成员后即可在此勾选。
        </p>
      ) : (
        <div className="space-y-2">
          {perms.map((p) => {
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
                        disabled={pending && pendingPerm === p.key}
                        onClick={() => toggle(p.key, c.userId)}
                        className={cn(
                          "cursor-pointer rounded-full border px-2.5 py-1 text-xs transition-colors disabled:opacity-50",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-card text-muted-foreground hover:bg-muted"
                        )}
                      >
                        {c.name}
                        {c.id === viewerMemberId ? "（我）" : ""}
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
  );
}

/* ---------------------------- 成员管理面板 ---------------------------- */

function MemberPanel({
  target,
  members,
  viewerMemberId,
  isOwner,
  onRemoved,
}: {
  target: FamilyMemberView;
  members: FamilyMemberView[];
  viewerMemberId: number;
  isOwner: boolean;
  onRemoved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState(target.name);
  const [editRelation, setEditRelation] = useState(target.relation);
  const [pwOpen, setPwOpen] = useState(false);
  const [newPw, setNewPw] = useState("");

  const canManageGrants = isOwner || target.id === viewerMemberId;
  const candidates = members.filter((m) => m.id !== target.id && m.role !== "owner");

  function enter() {
    startTransition(async () => {
      await switchView(target.id);
    });
  }

  function saveEdit() {
    if (!editName.trim()) {
      toast.error("请填写称呼");
      return;
    }
    startTransition(async () => {
      const res = await updateMember(target.id, {
        name: editName,
        relation: editRelation,
        generation: relationGeneration(editRelation),
      });
      if (res.ok) {
        toast.success(res.message ?? "已保存");
        setEditOpen(false);
      } else {
        toast.error(res.error);
      }
    });
  }

  function savePassword() {
    if (newPw.length < 8) {
      toast.error("新密码至少 8 位");
      return;
    }
    startTransition(async () => {
      const res = await resetMemberPassword(target.id, newPw);
      if (res.ok) {
        toast.success(res.message ?? "密码已重置");
        setPwOpen(false);
        setNewPw("");
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleRemove() {
    if (
      !window.confirm(
        `确定移除成员「${target.name}」？TA 的全部记录（孕期档案/常规指标、用药等）会一并删除，且无法恢复。`
      )
    ) {
      return;
    }
    startTransition(async () => {
      const res = await removeMember(target.id);
      if (res.ok) {
        toast.success(res.message ?? "已移除");
        onRemoved();
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>{target.name}</CardTitle>
            <Badge variant="outline">{target.relation}</Badge>
            <ModuleBadge module={target.module} />
            {target.role === "owner" && <Badge variant="default">主账号</Badge>}
            {target.id === viewerMemberId && <Badge variant="accent">我</Badge>}
          </div>
          <Button size="sm" onClick={enter} disabled={pending}>
            {target.id === viewerMemberId ? "进入我的记录" : `查看${target.name}的记录`}
          </Button>
        </div>
        <CardDescription>登录账号：{target.identifierMasked}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {canManageGrants ? (
          <GrantsEditor
            key={`${target.id}:${JSON.stringify(target.grants)}`}
            target={target}
            candidates={candidates}
            viewerMemberId={viewerMemberId}
          />
        ) : (
          <p className="text-xs text-muted-foreground">
            代记权限由{target.name}本人或主账号设置；所有家庭成员均可查看全部数据。
          </p>
        )}

        {isOwner && (
          <div className="space-y-3 border-t border-border/70 pt-4">
            <h4 className="flex items-center gap-1.5 text-sm font-medium">
              <ShieldCheck className="size-4 text-primary" />
              成员管理（仅主账号）
            </h4>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setEditOpen(!editOpen)}>
                <Pencil className="size-3.5" />
                编辑信息
              </Button>
              <Button size="sm" variant="outline" onClick={() => setPwOpen(!pwOpen)}>
                <KeyRound className="size-3.5" />
                重置密码
              </Button>
              {target.role !== "owner" && (
                <Button
                  size="sm"
                  variant="outline"
                  className="text-destructive hover:text-destructive"
                  onClick={handleRemove}
                  disabled={pending}
                >
                  <Trash2 className="size-3.5" />
                  移除成员
                </Button>
              )}
            </div>

            {editOpen && (
              <div className="grid gap-3 rounded-lg border border-border/70 p-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="em-name">称呼</Label>
                  <Input
                    id="em-name"
                    value={editName}
                    maxLength={20}
                    onChange={(e) => setEditName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="em-relation">关系</Label>
                  <Select
                    id="em-relation"
                    value={editRelation}
                    onChange={(e) => setEditRelation(e.target.value)}
                  >
                    {RELATIONS.map((r) => (
                      <option key={r.label} value={r.label}>
                        {r.label}（{GENERATION_LABELS[r.generation]}）
                      </option>
                    ))}
                    {!RELATIONS.some((r) => r.label === editRelation) && (
                      <option value={editRelation}>{editRelation}</option>
                    )}
                  </Select>
                </div>
                <div className="flex items-end">
                  <Button size="sm" onClick={saveEdit} disabled={pending}>
                    {pending ? "保存中…" : "保存信息"}
                  </Button>
                </div>
              </div>
            )}

            {pwOpen && (
              <div className="grid gap-3 rounded-lg border border-border/70 p-3 sm:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="em-pw">新密码（至少 8 位）</Label>
                  <Input
                    id="em-pw"
                    type="text"
                    autoComplete="off"
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                  />
                </div>
                <div className="flex items-end">
                  <Button size="sm" onClick={savePassword} disabled={pending}>
                    {pending ? "提交中…" : "确认重置"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* ---------------------------- 家庭页主体 ---------------------------- */

export function FamilyManager({
  members,
  viewerMemberId,
  isOwner,
}: {
  members: FamilyMemberView[];
  viewerMemberId: number;
  isOwner: boolean;
}) {
  const [selectedId, setSelectedId] = useState<number>(viewerMemberId);
  const [showCreate, setShowCreate] = useState(false);

  const effectiveId = members.some((m) => m.id === selectedId) ? selectedId : viewerMemberId;
  const selected =
    members.find((m) => m.id === effectiveId) ?? members[0] ?? null;

  return (
    <div className="space-y-4">
      {/* 族谱树 */}
      <Card>
        <CardHeader className="flex-row items-start justify-between gap-2">
          <div>
            <CardTitle>家族树</CardTitle>
            <CardDescription>按辈分排列，点击成员查看代记权限与成员管理</CardDescription>
          </div>
          {isOwner && !showCreate && (
            <Button size="sm" onClick={() => setShowCreate(true)}>
              <Plus className="size-3.5" />
              添加成员
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-2.5">
          {GENERATIONS.map((g) => {
            const group = members.filter((m) => m.generation === g);
            if (group.length === 0) return null;
            return (
              <div key={g} className="flex items-start gap-2.5">
                <div className="w-10 shrink-0 pt-2 text-right text-xs text-muted-foreground">
                  {GENERATION_LABELS[g]}
                </div>
                <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                  {group.map((m) => {
                    const active = m.id === effectiveId;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedId(m.id)}
                        className={cn(
                          "cursor-pointer rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors",
                          active
                            ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                            : "border-border bg-card hover:bg-muted"
                        )}
                      >
                        <span className="font-medium">{m.name}</span>
                        <span className="ml-1 text-muted-foreground">{m.relation}</span>
                        {m.role === "owner" && (
                          <span className="ml-1 rounded bg-primary/10 px-1 text-[10px] text-primary">
                            主账号
                          </span>
                        )}
                        {m.id === viewerMemberId && (
                          <span className="ml-1 rounded bg-accent px-1 text-[10px] text-accent-foreground">
                            我
                          </span>
                        )}
                        <span className="ml-1 text-[10px] text-muted-foreground">
                          {MODULE_LABELS[m.module as FamilyModule] ?? m.module}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          <p className="pt-1 text-xs text-muted-foreground">
            所有家庭成员都可以查看全部数据；成员的数据默认只能自己记录，可在此把某个项目的代记权限授予其他成员。
          </p>
        </CardContent>
      </Card>

      {isOwner && showCreate && (
        <CreateMemberForm onDone={() => setShowCreate(false)} />
      )}

      {selected && (
        <MemberPanel
          key={selected.id}
          target={selected}
          members={members}
          viewerMemberId={viewerMemberId}
          isOwner={isOwner}
          onRemoved={() => setSelectedId(viewerMemberId)}
        />
      )}
    </div>
  );
}
