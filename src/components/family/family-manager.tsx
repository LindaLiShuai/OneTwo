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
import { AvatarPicker } from "@/components/avatar-picker";
import { FamilyTreeCard, type TreeMember } from "@/components/family/family-tree";
import { MemberAvatar } from "@/components/family/member-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { isValidDateStr } from "@/lib/dates";
import { formatAge, relationToViewer } from "@/lib/kinship";
import {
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

function GenderField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>性别（用于族谱称谓）</Label>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">未填写</option>
        <option value="male">男</option>
        <option value="female">女</option>
      </Select>
    </div>
  );
}

function BirthDateField({
  id,
  value,
  today,
  onChange,
}: {
  id: string;
  value: string;
  today: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>出生日期（用于展示年龄）</Label>
      <Input
        id={id}
        type="date"
        max={today}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

/* ---------------------------- 添加成员（主账号） ---------------------------- */

function CreateMemberForm({ today, onDone }: { today: string; onDone: () => void }) {
  const [name, setName] = useState("");
  const [relation, setRelation] = useState("父亲");
  const [gender, setGender] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [avatar, setAvatar] = useState<string | null | undefined>(undefined);
  const [module, setModule] = useState<FamilyModule>("general");
  const [idcard, setIdcard] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [lmpDate, setLmpDate] = useState("");
  const [nickname, setNickname] = useState("");
  const [pending, startTransition] = useTransition();

  function handleSubmit() {
    if (!name.trim()) {
      toast.error("请填写称呼");
      return;
    }
    if (birthDate && birthDate > today) {
      toast.error("出生日期不能晚于今天");
      return;
    }
    if (!idcard.trim()) {
      toast.error("请填写身份证号");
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
        idcard,
        phone,
        email,
        password,
        lmpDate: module === "pregnancy" ? lmpDate : undefined,
        nickname: module === "pregnancy" ? nickname : undefined,
        gender,
        birthDate,
        avatar,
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
          成员账号由主账号直接创建；身份证号必填且唯一，手机号、邮箱可选，绑定后均可用于登录
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <AvatarPicker
          name={name || "新成员"}
          gender={gender}
          value={avatar}
          onChange={setAvatar}
          disabled={pending}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="cm-name">称呼 / 姓名</Label>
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
          <GenderField id="cm-gender" value={gender} onChange={setGender} />
          <BirthDateField id="cm-birth" value={birthDate} today={today} onChange={setBirthDate} />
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
            <Label htmlFor="cm-idcard">身份证号（必填）</Label>
            <Input
              id="cm-idcard"
              type="text"
              maxLength={18}
              autoComplete="off"
              placeholder="18 位身份证号"
              value={idcard}
              onChange={(e) => setIdcard(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cm-phone">手机号（可选，可用于登录）</Label>
            <Input
              id="cm-phone"
              type="text"
              maxLength={11}
              autoComplete="off"
              placeholder="11 位手机号"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cm-email">邮箱（可选，可用于登录）</Label>
            <Input
              id="cm-email"
              type="text"
              maxLength={100}
              autoComplete="off"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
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
  kinLabel,
  members,
  viewerMemberId,
  isOwner,
  today,
  onRemoved,
}: {
  target: FamilyMemberView;
  kinLabel: string;
  members: FamilyMemberView[];
  viewerMemberId: number;
  isOwner: boolean;
  today: string;
  onRemoved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState(target.name);
  const [editRelation, setEditRelation] = useState(target.relation);
  const [editGender, setEditGender] = useState(target.gender ?? "");
  const [editBirth, setEditBirth] = useState(target.birthDate ?? "");
  const [editAvatar, setEditAvatar] = useState<string | null | undefined>(undefined);
  const [pwOpen, setPwOpen] = useState(false);
  const [newPw, setNewPw] = useState("");

  const canManageGrants = isOwner || target.id === viewerMemberId;
  const candidates = members.filter((m) => m.id !== target.id && m.role !== "owner");
  const initialAvatarUrl =
    target.avatarVersion != null ? `/api/avatar/${target.id}?v=${target.avatarVersion}` : null;
  const profileMeta = [
    target.gender === "male" ? "男" : target.gender === "female" ? "女" : null,
    formatAge(target.birthDate, today),
  ]
    .filter(Boolean)
    .join(" · ");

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
    if (editBirth && editBirth > today) {
      toast.error("出生日期不能晚于今天");
      return;
    }
    startTransition(async () => {
      const res = await updateMember(target.id, {
        name: editName,
        relation: editRelation,
        generation: relationGeneration(editRelation),
        gender: editGender,
        birthDate: editBirth,
        avatar: editAvatar,
      });
      if (res.ok) {
        toast.success(res.message ?? "已保存");
        setEditOpen(false);
        setEditAvatar(undefined);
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
          <div className="flex min-w-0 items-center gap-3">
            <MemberAvatar
              memberId={target.id}
              name={target.name}
              gender={target.gender}
              avatarVersion={target.avatarVersion}
              size="md"
            />
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>{target.name}</CardTitle>
              {target.id === viewerMemberId ? (
                <Badge variant="accent">我</Badge>
              ) : (
                <Badge variant="outline">{kinLabel}</Badge>
              )}
              <ModuleBadge module={target.module} />
              {target.role === "owner" && <Badge variant="default">主账号</Badge>}
            </div>
          </div>
          <Button size="sm" onClick={enter} disabled={pending}>
            {target.id === viewerMemberId ? "进入我的记录" : `查看${target.name}的记录`}
          </Button>
        </div>
        <CardDescription>
          身份证号：{target.idcardMasked ?? "待补填"}
          {target.phoneMasked ? ` · 手机号：${target.phoneMasked}` : ""}
          {target.emailMasked ? ` · 邮箱：${target.emailMasked}` : ""}
          {profileMeta ? ` · ${profileMeta}` : ""}
        </CardDescription>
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
              <div className="space-y-3 rounded-lg border border-border/70 p-3">
                <AvatarPicker
                  name={editName || target.name}
                  gender={editGender}
                  memberId={target.id}
                  initialUrl={initialAvatarUrl}
                  value={editAvatar}
                  onChange={setEditAvatar}
                  disabled={pending}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="em-name">称呼 / 姓名</Label>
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
                  <GenderField id="em-gender" value={editGender} onChange={setEditGender} />
                  <BirthDateField
                    id="em-birth"
                    value={editBirth}
                    today={today}
                    onChange={setEditBirth}
                  />
                </div>
                <Button size="sm" onClick={saveEdit} disabled={pending}>
                  {pending ? "保存中…" : "保存信息"}
                </Button>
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
  today,
}: {
  members: FamilyMemberView[];
  viewerMemberId: number;
  isOwner: boolean;
  today: string;
}) {
  const [selectedId, setSelectedId] = useState<number>(viewerMemberId);
  const [showCreate, setShowCreate] = useState(false);

  const effectiveId = members.some((m) => m.id === selectedId) ? selectedId : viewerMemberId;
  const selected = members.find((m) => m.id === effectiveId) ?? members[0] ?? null;
  const viewer = members.find((m) => m.id === viewerMemberId) ?? null;
  const owner = members.find((m) => m.role === "owner") ?? null;
  const treeMembers: TreeMember[] = members.map((m) => ({
    id: m.id,
    name: m.name,
    gender: m.gender,
    avatarVersion: m.avatarVersion,
    generation: m.generation,
    module: m.module,
    role: m.role,
    kinLabel: viewer ? relationToViewer(viewer, m, owner?.gender) : m.relation,
    age: formatAge(m.birthDate, today),
    isSelf: m.id === viewerMemberId,
  }));

  return (
    <div className="space-y-4">
      <FamilyTreeCard
        members={treeMembers}
        activeId={effectiveId}
        onSelect={setSelectedId}
        title="家族树"
        caption="按辈分排列，称谓以当前登录人为基准；点击成员查看代记权限与成员管理"
        headerAction={
          isOwner && !showCreate ? (
            <Button size="sm" onClick={() => setShowCreate(true)}>
              <Plus className="size-3.5" />
              添加成员
            </Button>
          ) : undefined
        }
        footer={
          <p className="pt-1 text-xs text-muted-foreground">
            所有家庭成员都可以查看全部数据；成员的数据默认只能自己记录，可在此把某个项目的代记权限授予其他成员。
          </p>
        }
      />

      {isOwner && showCreate && (
        <CreateMemberForm today={today} onDone={() => setShowCreate(false)} />
      )}

      {selected && (
        <MemberPanel
          key={selected.id}
          target={selected}
          kinLabel={treeMembers.find((m) => m.id === selected.id)?.kinLabel ?? selected.relation}
          members={members}
          viewerMemberId={viewerMemberId}
          isOwner={isOwner}
          today={today}
          onRemoved={() => setSelectedId(viewerMemberId)}
        />
      )}
    </div>
  );
}
