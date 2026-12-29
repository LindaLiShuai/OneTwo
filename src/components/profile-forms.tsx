"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  changePassword,
  updateLoginIdentifier,
  updateOwnProfile,
  updateProfile,
} from "@/actions/profile";
import { AvatarPicker } from "@/components/avatar-picker";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/field";
import { calcEdd } from "@/lib/gestation";
import { isValidDateStr } from "@/lib/dates";
import { bmiOf, categoryOfBmi } from "@/lib/weight";
import { parseNumInput } from "@/lib/utils";

export interface ProfileInitial {
  nickname: string;
  lmpDate: string;
  heightCm: string;
  prePregnancyWeightKg: string;
}

export function ProfileForm({
  initial,
  today,
  isNew,
}: {
  initial: ProfileInitial;
  today: string;
  isNew?: boolean;
}) {
  const [nickname, setNickname] = useState(initial.nickname || "宝宝");
  const [lmpDate, setLmpDate] = useState(initial.lmpDate);
  const [heightCm, setHeightCm] = useState(initial.heightCm);
  const [preWeight, setPreWeight] = useState(initial.prePregnancyWeightKg);
  const [pending, startTransition] = useTransition();

  const edd = isValidDateStr(lmpDate) ? calcEdd(lmpDate) : null;
  const h = Number(heightCm);
  const w = Number(preWeight);
  const bmi = heightCm !== "" && preWeight !== "" && h > 0 && w > 0 ? bmiOf(w, h) : null;
  const cat = bmi != null ? categoryOfBmi(bmi) : null;

  function handleSave() {
    let height: number | null;
    let pre: number | null;
    try {
      height = parseNumInput(heightCm, "身高", { min: 100, max: 230 });
      pre = parseNumInput(preWeight, "孕前体重", { min: 25, max: 250 });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "输入有误");
      return;
    }
    if (!isValidDateStr(lmpDate)) {
      toast.error("请填写有效的末次月经日期");
      return;
    }
    startTransition(async () => {
      const res = await updateProfile({
        nickname,
        lmpDate,
        heightCm: height,
        prePregnancyWeightKg: pre,
      });
      if (res.ok) toast.success(res.message ?? "已保存");
      else toast.error(res.error);
    });
  }

  return (
    <div className="space-y-4">
      {isNew && (
        <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning-foreground">
          还没有孕期档案，请先填写末次月经日期以开始使用。
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="p-nickname">宝宝小名 / 称呼</Label>
          <Input
            id="p-nickname"
            value={nickname}
            maxLength={20}
            onChange={(e) => setNickname(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="p-lmp">末次月经第一天</Label>
          <Input
            id="p-lmp"
            type="date"
            max={today}
            value={lmpDate}
            onChange={(e) => setLmpDate(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="p-height">身高 (cm，可选)</Label>
          <Input
            id="p-height"
            type="number"
            step="any"
            inputMode="decimal"
            value={heightCm}
            placeholder="如 162"
            onChange={(e) => setHeightCm(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="p-weight">孕前体重 (kg，可选)</Label>
          <Input
            id="p-weight"
            type="number"
            step="any"
            inputMode="decimal"
            value={preWeight}
            placeholder="如 52"
            onChange={(e) => setPreWeight(e.target.value)}
          />
        </div>
      </div>

      <div className="rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm">
        {edd && (
          <p>
            预产期：<span className="font-medium text-primary">{edd}</span>
          </p>
        )}
        {bmi != null && cat && (
          <p className="mt-1 text-muted-foreground">
            孕前 BMI {bmi}（{cat.label}），全孕期推荐增重 {cat.totalMin}–{cat.totalMax} kg（中国 WS/T 801-2022）
          </p>
        )}
        <p className="mt-1 text-xs text-muted-foreground">
          修改末次月经日期会重新计算所有孕周与孕月归属，历史记录按日期保留。
        </p>
      </div>

      <Button onClick={handleSave} disabled={pending}>
        {pending ? "保存中…" : "保存档案"}
      </Button>
    </div>
  );
}

export interface SelfProfileInitial {
  name: string;
  gender: string;
  birthDate: string;
}

/** 本人资料：头像、姓名、性别、出生日期（展示在族谱树卡片上） */
export function SelfProfileForm({
  memberId,
  initial,
  avatarVersion,
  today,
}: {
  memberId: number;
  initial: SelfProfileInitial;
  avatarVersion: number | null;
  today: string;
}) {
  const [name, setName] = useState(initial.name);
  const [gender, setGender] = useState(initial.gender);
  const [birthDate, setBirthDate] = useState(initial.birthDate);
  const [avatar, setAvatar] = useState<string | null | undefined>(undefined);
  const [pending, startTransition] = useTransition();
  const initialUrl =
    avatarVersion != null ? `/api/avatar/${memberId}?v=${avatarVersion}` : null;

  function handleSave() {
    if (!name.trim()) {
      toast.error("请填写姓名或称呼");
      return;
    }
    if (birthDate && birthDate > today) {
      toast.error("出生日期不能晚于今天");
      return;
    }
    startTransition(async () => {
      const res = await updateOwnProfile({ name, gender, birthDate, avatar });
      if (res.ok) {
        toast.success(res.message ?? "已保存");
        setAvatar(undefined);
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <div className="space-y-4">
      <AvatarPicker
        name={name || "我"}
        gender={gender}
        memberId={memberId}
        initialUrl={initialUrl}
        value={avatar}
        onChange={setAvatar}
        disabled={pending}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="sp-name">姓名 / 称呼</Label>
          <Input
            id="sp-name"
            value={name}
            maxLength={20}
            placeholder="如：小美"
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sp-gender">性别</Label>
          <Select
            id="sp-gender"
            value={gender}
            onChange={(e) => setGender(e.target.value)}
          >
            <option value="">未填写</option>
            <option value="male">男</option>
            <option value="female">女</option>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sp-birth">出生日期</Label>
          <Input
            id="sp-birth"
            type="date"
            max={today}
            value={birthDate}
            onChange={(e) => setBirthDate(e.target.value)}
          />
        </div>
      </div>
      <Button onClick={handleSave} disabled={pending}>
        {pending ? "保存中…" : "保存个人资料"}
      </Button>
    </div>
  );
}

export function PasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, startTransition] = useTransition();

  function handleSave() {
    if (next !== confirm) {
      toast.error("两次输入的新密码不一致");
      return;
    }
    startTransition(async () => {
      const res = await changePassword(current, next);
      if (res.ok) {
        toast.success(res.message ?? "密码已修改");
        setCurrent("");
        setNext("");
        setConfirm("");
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="space-y-1.5">
        <Label htmlFor="pw-current">当前密码</Label>
        <Input
          id="pw-current"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pw-next">新密码（至少 8 位）</Label>
        <Input
          id="pw-next"
          type="password"
          autoComplete="new-password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pw-confirm">确认新密码</Label>
        <Input
          id="pw-confirm"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </div>
      <div className="sm:col-span-3">
        <Button
          variant="outline"
          onClick={handleSave}
          disabled={pending || !current || !next || !confirm}
        >
          {pending ? "提交中…" : "修改密码"}
        </Button>
      </div>
    </div>
  );
}

export function IdentifierForm({ currentMasked }: { currentMasked: string }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [pending, startTransition] = useTransition();

  function handleSave() {
    startTransition(async () => {
      const res = await updateLoginIdentifier(current, next);
      if (res.ok) {
        toast.success(res.message ?? "登录账号已更新");
        setCurrent("");
        setNext("");
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        当前登录账号：<span className="font-medium text-foreground">{currentMasked}</span>
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="id-current">当前密码（验证身份）</Label>
          <Input
            id="id-current"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="id-next">新登录账号（手机号 / 身份证号 / 邮箱）</Label>
          <Input
            id="id-next"
            type="text"
            autoComplete="username"
            placeholder="手机号 / 身份证号 / 邮箱"
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
        </div>
      </div>
      <Button
        variant="outline"
        onClick={handleSave}
        disabled={pending || !current || !next}
      >
        {pending ? "提交中…" : "更换登录账号"}
      </Button>
    </div>
  );
}
