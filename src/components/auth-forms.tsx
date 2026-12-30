"use client";

import { useActionState, useState } from "react";
import { completeIdcardAction, loginAction, logoutAction, setupAction } from "@/actions/auth";
import { AvatarPicker } from "@/components/avatar-picker";
import {
  BirthdayFieldset,
  useBirthdayFields,
  type BirthdayFieldState,
} from "@/components/birthday-fields";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/field";
import { addDays, isValidDateStr } from "@/lib/dates";
import { calcEdd, gestAgeAt } from "@/lib/gestation";
import { IDENTIFIER_HINT } from "@/lib/identifier";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, null);
  const [identifier, setIdentifier] = useState("");
  return (
    <form action={action} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="identifier">登录账号</Label>
        <Input
          id="identifier"
          name="identifier"
          type="text"
          required
          autoComplete="username"
          placeholder={IDENTIFIER_HINT}
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
        />
        <p className="text-xs text-muted-foreground">
          支持身份证号、已绑定的手机号或邮箱登录，三者任一 + 密码均可
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="password">密码</Label>
        <Input id="password" name="password" type="password" required autoComplete="current-password" />
      </div>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "登录中…" : "登录"}
      </Button>
    </form>
  );
}

export function SetupForm({
  today,
  requireSetupToken = false,
}: {
  today: string;
  requireSetupToken?: boolean;
}) {
  const [state, action, pending] = useActionState(setupAction, null);
  const [setupToken, setSetupToken] = useState("");
  const [idcard, setIdcard] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [memberName, setMemberName] = useState("");
  const [module, setModule] = useState<"pregnancy" | "general">("pregnancy");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [nickname, setNickname] = useState("");
  const [lmp, setLmp] = useState("");
  const [eddInput, setEddInput] = useState("");
  const [gender, setGender] = useState("");
  const [birthdayInitial] = useState<BirthdayFieldState>({
    birthDate: "",
    lunarMonth: "",
    lunarDay: "",
    lunarLeap: false,
  });
  const birthday = useBirthdayFields(birthdayInitial, today);
  const [avatar, setAvatar] = useState<string | null | undefined>(undefined);
  const [clientError, setClientError] = useState<string | null>(null);

  const effectiveLmp = isValidDateStr(lmp)
    ? lmp
    : isValidDateStr(eddInput)
      ? addDays(eddInput, -280)
      : null;
  const preview = effectiveLmp
    ? { edd: calcEdd(effectiveLmp), age: gestAgeAt(effectiveLmp, today) }
    : null;

  const error = clientError ?? state?.error ?? null;

  return (
    <form
      action={action}
      className="space-y-4"
      onSubmit={(e) => {
        const fd = new FormData(e.currentTarget);
        if (String(fd.get("password")) !== String(fd.get("confirm"))) {
          e.preventDefault();
          setClientError("两次输入的密码不一致");
          return;
        }
        setClientError(null);
      }}
    >
      {requireSetupToken && (
        <div className="space-y-1.5 rounded-lg border border-warning/40 bg-warning/10 p-3">
          <Label htmlFor="setupToken">初始化令牌</Label>
          <Input
            id="setupToken"
            name="setupToken"
            type="password"
            required
            autoComplete="off"
            placeholder="填写服务器环境变量 SETUP_TOKEN 中的值"
            value={setupToken}
            onChange={(e) => setSetupToken(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            首次初始化需要验证部署时设置的 SETUP_TOKEN，初始化完成后可从服务器环境变量中移除。
          </p>
        </div>
      )}
      <AvatarPicker
        name={memberName || displayName || "我"}
        gender={gender}
        value={avatar}
        onChange={setAvatar}
        inputName="avatar"
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="idcard">身份证号（必填）</Label>
          <Input
            id="idcard"
            name="idcard"
            type="text"
            required
            maxLength={18}
            autoComplete="off"
            placeholder="18 位身份证号"
            value={idcard}
            onChange={(e) => {
              const v = e.target.value;
              setIdcard(v);
              birthday.applyIdCard(v);
            }}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="phone">手机号（可选，可用于登录）</Label>
          <Input
            id="phone"
            name="phone"
            type="text"
            maxLength={11}
            autoComplete="off"
            placeholder="11 位手机号"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="email">邮箱（可选，可用于登录）</Label>
          <Input
            id="email"
            name="email"
            type="text"
            maxLength={100}
            autoComplete="off"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="displayName">怎么称呼你（可选）</Label>
          <Input
            id="displayName"
            name="displayName"
            maxLength={30}
            placeholder="例如：小雅"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="memberName">在家族中的称呼（默认同上方）</Label>
          <Input
            id="memberName"
            name="memberName"
            maxLength={20}
            placeholder="例如：妈妈 / 我"
            value={memberName}
            onChange={(e) => setMemberName(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="gender">性别（可选，用于族谱称谓）</Label>
          <Select
            id="gender"
            name="gender"
            value={gender}
            onChange={(e) => setGender(e.target.value)}
          >
            <option value="">未填写</option>
            <option value="male">男</option>
            <option value="female">女</option>
          </Select>
        </div>
        <BirthdayFieldset
          idPrefix="setup"
          today={today}
          fields={birthday.fields}
          onBirthDateChange={birthday.setBirthDate}
          onLunarMonthChange={birthday.setLunarMonth}
          onLunarDayChange={birthday.setLunarDay}
          onLunarLeapChange={birthday.setLunarLeap}
          disabled={pending}
          hint="输入身份证号会自动回填阳历与农历生日，也可分别手动修改"
        />
        <div className="space-y-1.5">
          <Label htmlFor="module">使用的模块</Label>
          <Select
            id="module"
            name="module"
            value={module}
            onChange={(e) => setModule(e.target.value === "general" ? "general" : "pregnancy")}
          >
            <option value="pregnancy">孕期手记（准妈妈）</option>
            <option value="general">常规指标（体重、血压、血糖、用药等）</option>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">密码（至少 8 位）</Label>
          <Input
            id="password"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirm">确认密码</Label>
          <Input
            id="confirm"
            name="confirm"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        身份证号必填且唯一；手机号、邮箱可选，绑定后与身份证号任一 + 密码均可登录。所有号码仅以哈希形式保存，界面只展示脱敏信息。
      </p>

      {module === "pregnancy" && (
        <div className="rounded-lg border border-border bg-muted/40 p-3">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="lmpDate">末次月经第一天</Label>
              <Input
                id="lmpDate"
                name="lmpDate"
                type="date"
                max={today}
                value={lmp}
                onChange={(e) => setLmp(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="eddDate">或填写预产期（自动反推）</Label>
              <Input
                id="eddDate"
                name="eddDate"
                type="date"
                value={eddInput}
                onChange={(e) => {
                  const v = e.target.value;
                  setEddInput(v);
                  if (isValidDateStr(v)) setLmp(addDays(v, -280));
                }}
              />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <Label htmlFor="nickname">宝宝小名（可选）</Label>
            <Input
              id="nickname"
              name="nickname"
              maxLength={20}
              placeholder="宝宝"
              className="h-8 w-36"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
            />
          </div>
          {preview && (
            <p className="mt-3 text-sm text-primary">
              预产期 {preview.edd} · 今天是{preview.age.label}
              {preview.age.days >= 0 && preview.age.days <= 280 && (
                <span className="text-muted-foreground">
                  （已走过 {Math.round((preview.age.days / 280) * 100)}%）
                </span>
              )}
            </p>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            孕期所有周、月的划分都由末次月经日期推算（足月 40 周 = 280 天），之后可在「设置」中修改。
          </p>
        </div>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "正在创建…" : "创建主账号并开始"}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        主账号创建后可登录，在家族树中右键（触屏长按）成员卡片即可添加父母、配偶、兄弟姐妹或子女；各成员的记录项目与可见/代记权限在成员主页的「记录与权限」中配置。
      </p>
    </form>
  );
}

/** 存量账号登录后强制补填身份证号 */
export function CompleteIdcardForm({
  idcardMasked,
  phoneMasked,
  emailMasked,
}: {
  idcardMasked: string;
  phoneMasked: string | null;
  emailMasked: string | null;
}) {
  const [state, action, pending] = useActionState(completeIdcardAction, null);
  return (
    <div className="space-y-4">
      <form action={action} className="space-y-4">
        <div className="space-y-1 rounded-lg border border-border bg-muted/40 p-3 text-sm">
          <p className="font-medium">当前绑定的登录方式</p>
          <ul className="mt-1 space-y-0.5 text-muted-foreground">
            <li>身份证号：{idcardMasked || "待补填"}</li>
            {phoneMasked && <li>手机号：{phoneMasked}</li>}
            {emailMasked && <li>邮箱：{emailMasked}</li>}
          </ul>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="complete-idcard">身份证号（必填）</Label>
          <Input
            id="complete-idcard"
            name="idcard"
            type="text"
            required
            maxLength={18}
            autoComplete="off"
            placeholder="18 位身份证号"
          />
          <p className="text-xs text-muted-foreground">
            为便于家庭成员身份管理，请先补填身份证号后继续使用。身份证号仅以哈希形式保存，界面只展示脱敏号码（如 110***********123X）。保存后，身份证号中的出生日期会自动回填为阳历与农历生日，之后可在「设置 - 个人资料」中手动修改。
          </p>
        </div>
        {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? "保存中…" : "保存并进入"}
        </Button>
      </form>
      <form action={logoutAction}>
        <Button type="submit" variant="ghost" className="w-full">
          退出登录 / 切换账号
        </Button>
      </form>
    </div>
  );
}
