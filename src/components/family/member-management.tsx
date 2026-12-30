"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { KeyRound, Pencil, ShieldCheck, Trash2, X } from "lucide-react";
import { removeMember, resetMemberPassword, updateMember } from "@/actions/family";
import { switchView } from "@/actions/view";
import { AvatarPicker } from "@/components/avatar-picker";
import {
  BirthdayFieldset,
  birthdayPayload,
  isLunarBirthdayIncomplete,
  useBirthdayFields,
} from "@/components/birthday-fields";
import { MemberAvatar } from "@/components/family/member-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/field";
import { formatAge } from "@/lib/kinship";
import { recordStatusLabel } from "@/lib/metrics";
import { GENERATION_LABELS, RELATIONS } from "@/lib/permissions";
import type { FamilyMemberView } from "@/lib/agg";

function relationGeneration(relation: string, fallback: number): number {
  return RELATIONS.find((r) => r.label === relation)?.generation ?? fallback;
}

/** 父母候选：必须是上一辈分的成员，且不能是本人 */
function parentCandidates(
  members: FamilyMemberView[],
  generation: number,
  excludeId: number | null
): FamilyMemberView[] {
  const gen = generation - 1;
  return members.filter((m) => m.generation === gen && m.id !== excludeId);
}

function ParentFields({
  idPrefix,
  members,
  generation,
  excludeId,
  fatherId,
  motherId,
  onFatherChange,
  onMotherChange,
  disabled,
}: {
  idPrefix: string;
  members: FamilyMemberView[];
  generation: number;
  excludeId: number | null;
  fatherId: string;
  motherId: string;
  onFatherChange: (v: string) => void;
  onMotherChange: (v: string) => void;
  disabled?: boolean;
}) {
  const candidates = parentCandidates(members, generation, excludeId);
  const genLabel = GENERATION_LABELS[generation - 1] ?? "上一辈分";
  const fatherValue = candidates.some((m) => String(m.id) === fatherId) ? fatherId : "";
  const motherValue = candidates.some((m) => String(m.id) === motherId) ? motherId : "";
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-father`}>父亲（可选，仅{genLabel}成员）</Label>
        <Select
          id={`${idPrefix}-father`}
          value={fatherValue}
          disabled={disabled}
          onChange={(e) => onFatherChange(e.target.value)}
        >
          <option value="">未填写</option>
          {candidates
            .filter((m) => String(m.id) !== motherValue)
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}（{m.relation}）
              </option>
            ))}
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-mother`}>母亲（可选，仅{genLabel}成员）</Label>
        <Select
          id={`${idPrefix}-mother`}
          value={motherValue}
          disabled={disabled}
          onChange={(e) => onMotherChange(e.target.value)}
        >
          <option value="">未填写</option>
          {candidates
            .filter((m) => String(m.id) !== fatherValue)
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}（{m.relation}）
              </option>
            ))}
        </Select>
      </div>
    </>
  );
}

function RecordStatusBadge({
  module,
  enabledMetrics,
}: {
  module: string;
  enabledMetrics: string[];
}) {
  const status = recordStatusLabel({ module, enabledMetrics });
  const label = status === "孕期" ? "孕期手记" : status === "常规" ? "常规记录" : "未设置记录项目";
  return (
    <Badge variant={status === "孕期" ? "accent" : status === "常规" ? "secondary" : "outline"}>
      {label}
    </Badge>
  );
}

function GenderField({
  id,
  value,
  onChange,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>性别（用于族谱称谓）</Label>
      <Select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">未填写</option>
        <option value="male">男</option>
        <option value="female">女</option>
      </Select>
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
  onClose,
}: {
  target: FamilyMemberView;
  kinLabel: string;
  members: FamilyMemberView[];
  viewerMemberId: number;
  isOwner: boolean;
  today: string;
  onRemoved: () => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState(target.name);
  const [editRelation, setEditRelation] = useState(target.relation);
  const [editGeneration, setEditGeneration] = useState(target.generation);
  const [editFather, setEditFather] = useState(
    target.fatherMemberId != null ? String(target.fatherMemberId) : ""
  );
  const [editMother, setEditMother] = useState(
    target.motherMemberId != null ? String(target.motherMemberId) : ""
  );
  const [editGender, setEditGender] = useState(target.gender ?? "");
  const birthday = useBirthdayFields(
    {
      birthDate: target.birthDate ?? "",
      lunarMonth: target.lunarBirthMonth != null ? String(target.lunarBirthMonth) : "",
      lunarDay: target.lunarBirthDay != null ? String(target.lunarBirthDay) : "",
      lunarLeap: target.lunarBirthIsLeap,
    },
    today
  );
  const [editAvatar, setEditAvatar] = useState<string | null | undefined>(undefined);
  const [pwOpen, setPwOpen] = useState(false);
  const [newPw, setNewPw] = useState("");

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

  function handleEditRelationChange(next: string) {
    setEditRelation(next);
    const nextGen = relationGeneration(next, editGeneration);
    setEditGeneration(nextGen);
    const cands = parentCandidates(members, nextGen, target.id);
    const valid = (id: string) => id === "" || cands.some((m) => String(m.id) === id);
    if (!valid(editFather)) setEditFather("");
    if (!valid(editMother)) setEditMother("");
  }

  function saveEdit() {
    if (!editName.trim()) {
      toast.error("请填写称呼");
      return;
    }
    if (birthday.fields.birthDate && birthday.fields.birthDate > today) {
      toast.error("出生日期不能晚于今天");
      return;
    }
    if (isLunarBirthdayIncomplete(birthday.fields)) {
      toast.error("请完整选择农历生日的月份和日期，或同时清空");
      return;
    }
    const cands = parentCandidates(members, editGeneration, target.id);
    const fatherId = cands.some((m) => String(m.id) === editFather) ? Number(editFather) : null;
    const motherId = cands.some((m) => String(m.id) === editMother) ? Number(editMother) : null;
    startTransition(async () => {
      const res = await updateMember(target.id, {
        name: editName,
        relation: editRelation,
        generation: editGeneration,
        gender: editGender,
        ...birthdayPayload(birthday.fields),
        avatar: editAvatar,
        fatherMemberId: fatherId,
        motherMemberId: motherId,
      });
      if (res.ok) {
        toast.success(res.message ?? "已保存");
        setEditOpen(false);
        setEditAvatar(undefined);
        router.refresh();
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
    <Card className="rounded-none border-0 shadow-none sm:rounded-2xl">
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
              <RecordStatusBadge
                module={target.module}
                enabledMetrics={target.enabledMetrics}
              />
              {target.role === "owner" && <Badge variant="default">主账号</Badge>}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button size="sm" onClick={enter} disabled={pending}>
              {target.id === viewerMemberId ? "进入我的主页" : `进入${target.name}的主页`}
            </Button>
            <Button
              size="icon"
              variant="ghost"
              onClick={onClose}
              aria-label="关闭成员管理"
              title="关闭"
            >
              <X className="size-4" />
            </Button>
          </div>
        </div>
        <CardDescription>
          身份证号：{target.idcardMasked ?? "待补填"}
          {target.phoneMasked ? ` · 手机号：${target.phoneMasked}` : ""}
          {target.emailMasked ? ` · 邮箱：${target.emailMasked}` : ""}
          {profileMeta ? ` · ${profileMeta}` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
          记录项目、可见与代记权限由{target.name}本人或主账号在成员主页的「记录与权限」中配置；成员记录默认仅本人可见、可写，可写自动包含可见。
        </p>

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
                      onChange={(e) => handleEditRelationChange(e.target.value)}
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
                  <ParentFields
                    idPrefix="em"
                    members={members}
                    generation={editGeneration}
                    excludeId={target.id}
                    fatherId={editFather}
                    motherId={editMother}
                    onFatherChange={setEditFather}
                    onMotherChange={setEditMother}
                    disabled={pending}
                  />
                  <GenderField
                    id="em-gender"
                    value={editGender}
                    onChange={setEditGender}
                    disabled={pending}
                  />
                  <BirthdayFieldset
                    idPrefix="em"
                    today={today}
                    fields={birthday.fields}
                    onBirthDateChange={birthday.setBirthDate}
                    onLunarMonthChange={birthday.setLunarMonth}
                    onLunarDayChange={birthday.setLunarDay}
                    onLunarLeapChange={birthday.setLunarLeap}
                    disabled={pending}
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

/** 成员管理弹层：主账号在家族树右键（长按）成员卡片选择「管理该成员」打开 */
export function MemberPanelDialog({
  target,
  kinLabel,
  members,
  viewerMemberId,
  isOwner,
  today,
  onRemoved,
  onClose,
}: {
  target: FamilyMemberView;
  kinLabel: string;
  members: FamilyMemberView[];
  viewerMemberId: number;
  isOwner: boolean;
  today: string;
  onRemoved: () => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.focus();
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handleKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`管理成员 ${target.name}`}
        tabIndex={-1}
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-border bg-card shadow-xl outline-none sm:max-w-xl sm:rounded-2xl"
      >
        <MemberPanel
          target={target}
          kinLabel={kinLabel}
          members={members}
          viewerMemberId={viewerMemberId}
          isOwner={isOwner}
          today={today}
          onRemoved={onRemoved}
          onClose={onClose}
        />
      </div>
    </div>
  );
}
