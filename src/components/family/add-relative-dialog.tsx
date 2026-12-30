"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { UserPlus, X } from "lucide-react";
import { createRelative } from "@/actions/family";
import { AvatarPicker } from "@/components/avatar-picker";
import {
  BirthdayFieldset,
  birthdayPayload,
  isLunarBirthdayIncomplete,
  useBirthdayFields,
} from "@/components/birthday-fields";
import type { TreeMember } from "@/components/family/family-tree";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/field";
import type { FamilyMemberView } from "@/lib/agg";
import { GENERATION_LABELS } from "@/lib/permissions";
import {
  deriveRelativeRelation,
  relativeGeneration,
  relativeOption,
  type RelativeType,
} from "@/lib/relatives";
import { findAnchorSpouseId, type TreeMemberNode } from "@/lib/tree";

function defaultGender(type: RelativeType, anchorGender: string | null): string {
  if (type === "father" || type === "brother" || type === "son") return "male";
  if (type === "mother" || type === "sister" || type === "daughter") return "female";
  if (anchorGender === "male") return "female";
  if (anchorGender === "female") return "male";
  return "";
}

/** 添加直系亲属弹层：只填身份与账号信息，亲属关系由系统自动关联；记录项目进入成员主页后再设置 */
export function AddRelativeDialog({
  anchor,
  relativeType,
  members,
  today,
  onClose,
  onCreated,
}: {
  anchor: TreeMember;
  relativeType: RelativeType;
  members: FamilyMemberView[];
  today: string;
  onClose: () => void;
  onCreated: (memberId: number) => void;
}) {
  const option = relativeOption(relativeType);
  const isChild = relativeType === "son" || relativeType === "daughter";
  const dialogRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);

  const [name, setName] = useState("");
  const [gender, setGender] = useState(() => defaultGender(relativeType, anchor.gender));
  const [idcard, setIdcard] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [avatar, setAvatar] = useState<string | null | undefined>(undefined);
  const [otherParentId, setOtherParentId] = useState("");

  const birthday = useBirthdayFields(
    { birthDate: "", lunarMonth: "", lunarDay: "", lunarLeap: false },
    today
  );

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
  const inferredSpouseId = findAnchorSpouseId(nodes, anchor.id);
  const inferredSpouse = members.find((m) => m.id === inferredSpouseId) ?? null;

  const otherParentCandidates = useMemo(() => {
    if (!isChild) return [];
    const anchorSlot = anchor.gender === "female" ? "mother" : "father";
    return members.filter((m) => {
      if (m.generation !== anchor.generation || m.id === anchor.id) return false;
      if (m.gender === "male" && anchorSlot === "father") return false;
      if (m.gender === "female" && anchorSlot === "mother") return false;
      return true;
    });
  }, [isChild, members, anchor]);

  const selectedOtherParent =
    otherParentId !== ""
      ? members.find((m) => String(m.id) === otherParentId) ?? null
      : null;
  const autoParentLabel = inferredSpouse
    ? `自动（关联 ${inferredSpouse.name}）`
    : "暂不关联";
  const otherParentText = selectedOtherParent
    ? selectedOtherParent.name
    : inferredSpouse
      ? inferredSpouse.name
      : "暂不关联";

  const generation = relativeGeneration(anchor.generation, relativeType);
  const previewRelation = deriveRelativeRelation(
    {
      generation: anchor.generation,
      gender: anchor.gender,
      role: anchor.role,
      relation: anchor.relation,
    },
    relativeType,
    gender || null
  );

  let linkDescription: string;
  if (relativeType === "father" || relativeType === "mother") {
    linkDescription = `将设为「${anchor.name}」的${option.label}，称谓记为「${previewRelation}」；${anchor.name} 的兄弟姐妹（如有）会一并关联该家长。`;
  } else if (relativeType === "spouse") {
    linkDescription = `将与「${anchor.name}」互为配偶，称谓记为「${previewRelation}」；${anchor.name} 的子女若缺少另一方家长会自动补齐。`;
  } else if (relativeType === "brother" || relativeType === "sister") {
    linkDescription = `将设为「${anchor.name}」的${option.label}，称谓记为「${previewRelation}」；优先共享「${anchor.name}」已有的父母信息。`;
  } else {
    linkDescription = `将设为「${anchor.name}」的${option.label}，称谓记为「${previewRelation}」；另一位家长：${otherParentText}。`;
  }

  useEffect(() => {
    nameRef.current?.focus();
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !pending) onClose();
    }
    window.addEventListener("keydown", handleKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handleKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose, pending]);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    if (!name.trim()) {
      toast.error("请填写姓名");
      return;
    }
    if (!idcard.trim()) {
      toast.error("请填写身份证号");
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
    if (password.length < 8) {
      toast.error("初始密码至少 8 位");
      return;
    }
    if (
      isChild &&
      otherParentId !== "" &&
      !otherParentCandidates.some((m) => String(m.id) === otherParentId)
    ) {
      toast.error("另一位家长不在可选范围内");
      return;
    }
    setPending(true);
    void createRelative({
      anchorMemberId: anchor.id,
      relativeType,
      name,
      idcard,
      phone,
      email,
      password,
      gender,
      ...birthdayPayload(birthday.fields),
      avatar,
      otherParentId: isChild && otherParentId !== "" ? Number(otherParentId) : null,
    })
      .then((res) => {
        if (res.ok) {
          toast.success(res.message ?? "已添加");
          onCreated(res.memberId);
        } else {
          toast.error(res.error);
          setPending(false);
        }
      })
      .catch(() => {
        toast.error("添加失败，请稍后重试");
        setPending(false);
      });
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !pending) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-relative-title"
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-border bg-card p-4 shadow-xl sm:max-w-lg sm:rounded-2xl sm:p-5"
      >
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h2 id="add-relative-title" className="text-base font-semibold">
              为「{anchor.name}」添加{option.label}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {generation != null
                ? `族谱位置：${GENERATION_LABELS[generation]} · `
                : ""}
              {anchor.name} 的{option.label} · 添加后可在 TA 的成员主页设置记录项目
            </p>
          </div>
          <Button
            size="icon"
            variant="ghost"
            onClick={onClose}
            disabled={pending}
            aria-label="关闭添加窗口"
            title="关闭"
          >
            <X className="size-4" />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <AvatarPicker
            name={name || "新成员"}
            gender={gender}
            value={avatar}
            onChange={setAvatar}
            disabled={pending}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ar-name">姓名（必填）</Label>
              <Input
                ref={nameRef}
                id="ar-name"
                value={name}
                maxLength={20}
                placeholder={`如：${anchor.name}的${option.label}`}
                onChange={(e) => setName(e.target.value)}
                disabled={pending}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ar-gender">性别（用于称谓与族谱连线）</Label>
              <Select
                id="ar-gender"
                value={gender}
                disabled={pending}
                onChange={(e) => setGender(e.target.value)}
              >
                <option value="">未填写</option>
                <option value="male">男</option>
                <option value="female">女</option>
              </Select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="ar-idcard">身份证号（必填）</Label>
              <Input
                id="ar-idcard"
                type="text"
                maxLength={18}
                autoComplete="off"
                placeholder="18 位身份证号"
                value={idcard}
                onChange={(e) => {
                  const v = e.target.value;
                  setIdcard(v);
                  birthday.applyIdCard(v);
                }}
                disabled={pending}
              />
            </div>
            <BirthdayFieldset
              idPrefix="ar"
              today={today}
              fields={birthday.fields}
              onBirthDateChange={birthday.setBirthDate}
              onLunarMonthChange={birthday.setLunarMonth}
              onLunarDayChange={birthday.setLunarDay}
              onLunarLeapChange={birthday.setLunarLeap}
              disabled={pending}
              hint="输入身份证号自动回填阳历与农历生日，也可分别手动修改"
            />
            {isChild && (
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="ar-other-parent">另一位家长（可选）</Label>
                <Select
                  id="ar-other-parent"
                  value={otherParentId}
                  disabled={pending || otherParentCandidates.length === 0}
                  onChange={(e) => setOtherParentId(e.target.value)}
                >
                  <option value="">{autoParentLabel}</option>
                  {otherParentCandidates.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}（{m.relation}）
                    </option>
                  ))}
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  仅可选择与「{anchor.name}」同辈且性别不冲突的成员；不选择时按已有配偶自动关联。
                </p>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="ar-phone">手机号（可选，可用于登录）</Label>
              <Input
                id="ar-phone"
                type="text"
                maxLength={11}
                autoComplete="off"
                placeholder="11 位手机号"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                disabled={pending}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ar-email">邮箱（可选，可用于登录）</Label>
              <Input
                id="ar-email"
                type="text"
                maxLength={100}
                autoComplete="off"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={pending}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="ar-password">初始密码（至少 8 位）</Label>
              <Input
                id="ar-password"
                type="text"
                autoComplete="off"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={pending}
              />
            </div>
          </div>

          <p className="rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-xs leading-5 text-muted-foreground">
            {linkDescription}
            <br />
            记录项目默认为空，可进入 TA 的成员主页在「记录与权限」中选择；记录默认仅本人可见、可写。
          </p>

          <div className="flex items-center gap-2">
            <Button type="submit" disabled={pending}>
              <UserPlus className="size-4" />
              {pending ? "添加中…" : `添加${option.label}`}
            </Button>
            <Button variant="ghost" onClick={onClose} disabled={pending}>
              取消
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
