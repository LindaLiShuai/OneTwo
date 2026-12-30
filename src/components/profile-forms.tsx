"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  changePassword,
  updateLoginMethods,
  updateOwnProfile,
  updateProfile,
} from "@/actions/profile";
import { AvatarPicker } from "@/components/avatar-picker";
import {
  BirthdayFieldset,
  birthdayPayload,
  isLunarBirthdayIncomplete,
  useBirthdayFields,
} from "@/components/birthday-fields";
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
  lunarBirthMonth: string;
  lunarBirthDay: string;
  lunarBirthIsLeap: boolean;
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
  const birthday = useBirthdayFields(
    {
      birthDate: initial.birthDate,
      lunarMonth: initial.lunarBirthMonth,
      lunarDay: initial.lunarBirthDay,
      lunarLeap: initial.lunarBirthIsLeap,
    },
    today
  );
  const [avatar, setAvatar] = useState<string | null | undefined>(undefined);
  const [pending, startTransition] = useTransition();
  const initialUrl =
    avatarVersion != null ? `/api/avatar/${memberId}?v=${avatarVersion}` : null;

  function handleSave() {
    if (!name.trim()) {
      toast.error("请填写姓名或称呼");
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
    startTransition(async () => {
      const res = await updateOwnProfile({
        name,
        gender,
        ...birthdayPayload(birthday.fields),
        avatar,
      });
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
      <div className="grid gap-4 sm:grid-cols-2">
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
      </div>
      <BirthdayFieldset
        idPrefix="sp"
        today={today}
        fields={birthday.fields}
        onBirthDateChange={birthday.setBirthDate}
        onLunarMonthChange={birthday.setLunarMonth}
        onLunarDayChange={birthday.setLunarDay}
        onLunarLeapChange={birthday.setLunarLeap}
        disabled={pending}
      />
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

export function LoginMethodsForm({
  idcardMasked,
  phoneMasked,
  emailMasked,
}: {
  idcardMasked: string;
  phoneMasked: string | null;
  emailMasked: string | null;
}) {
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [idcard, setIdcard] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [clearPhone, setClearPhone] = useState(false);
  const [clearEmail, setClearEmail] = useState(false);
  const [pending, startTransition] = useTransition();
  // 避免浏览器密码管理器把保存的登录账号自动填进身份证号/手机号/邮箱输入框
  const [editable, setEditable] = useState({ idcard: false, phone: false, email: false });
  function unlock(field: "idcard" | "phone" | "email") {
    setEditable((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
  }

  function handleSave() {
    if (!current) {
      toast.error("请输入当前密码验证身份");
      return;
    }
    if (!idcard.trim() && !phone.trim() && !email.trim() && !clearPhone && !clearEmail) {
      toast.error("请填写要绑定的登录方式，或选择解除绑定");
      return;
    }
    startTransition(async () => {
      const res = await updateLoginMethods({
        currentPassword: current,
        idcard,
        phone,
        email,
        clearPhone,
        clearEmail,
      });
      if (res.ok) {
        toast.success(res.message ?? "登录方式已更新");
        setCurrent("");
        setIdcard("");
        setPhone("");
        setEmail("");
        setClearPhone(false);
        setClearEmail(false);
        setEditable({ idcard: false, phone: false, email: false });
        router.refresh();
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-1.5 rounded-lg bg-muted/40 p-3 text-sm sm:grid-cols-3">
        <p>
          身份证号（必填）：
          <span className="font-medium text-foreground">{idcardMasked || "未填写"}</span>
        </p>
        <p>
          手机号：
          <span className="font-medium text-foreground">{phoneMasked ?? "未绑定"}</span>
        </p>
        <p>
          邮箱：
          <span className="font-medium text-foreground">{emailMasked ?? "未绑定"}</span>
        </p>
      </div>
      <p className="text-xs text-muted-foreground">
        身份证号必填且唯一；手机号、邮箱可选，绑定后三者任一 + 密码均可登录。下方留空表示保持当前绑定不变。重新填写身份证号保存后，阳历与农历生日会按新号码中的出生日期自动回填，可在上方「个人资料」中再修改。
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="lm-idcard">更换身份证号（留空不变）</Label>
          <Input
            id="lm-idcard"
            type="text"
            maxLength={18}
            autoComplete="off"
            readOnly={!editable.idcard}
            onFocus={() => unlock("idcard")}
            onPointerDown={() => unlock("idcard")}
            placeholder="18 位身份证号"
            value={idcard}
            onChange={(e) => setIdcard(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lm-phone">绑定 / 更换手机号（留空不变）</Label>
          <Input
            id="lm-phone"
            type="text"
            maxLength={11}
            autoComplete="off"
            readOnly={!editable.phone}
            onFocus={() => unlock("phone")}
            onPointerDown={() => unlock("phone")}
            placeholder="11 位手机号"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              if (e.target.value) setClearPhone(false);
            }}
          />
          {phoneMasked && (
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
              <input
                type="checkbox"
                className="accent-primary"
                checked={clearPhone}
                onChange={(e) => {
                  setClearPhone(e.target.checked);
                  if (e.target.checked) setPhone("");
                }}
              />
              解除当前手机号绑定
            </label>
          )}
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="lm-email">绑定 / 更换邮箱（留空不变）</Label>
          <Input
            id="lm-email"
            type="text"
            maxLength={100}
            autoComplete="off"
            readOnly={!editable.email}
            onFocus={() => unlock("email")}
            onPointerDown={() => unlock("email")}
            placeholder="name@example.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (e.target.value) setClearEmail(false);
            }}
          />
          {emailMasked && (
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
              <input
                type="checkbox"
                className="accent-primary"
                checked={clearEmail}
                onChange={(e) => {
                  setClearEmail(e.target.checked);
                  if (e.target.checked) setEmail("");
                }}
              />
              解除当前邮箱绑定
            </label>
          )}
        </div>
      </div>
      <div className="space-y-3 border-t border-border/70 pt-3">
        <div className="space-y-1.5 sm:max-w-sm">
          <Label htmlFor="lm-current">当前密码（验证身份）</Label>
          <Input
            id="lm-current"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </div>
        <Button variant="outline" onClick={handleSave} disabled={pending}>
          {pending ? "提交中…" : "保存登录方式"}
        </Button>
      </div>
    </div>
  );
}
