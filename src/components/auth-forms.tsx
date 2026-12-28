"use client";

import { useActionState, useState } from "react";
import { loginAction, setupAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/field";
import { addDays, isValidDateStr } from "@/lib/dates";
import { calcEdd, gestAgeAt } from "@/lib/gestation";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, null);
  const [email, setEmail] = useState("");
  return (
    <form action={action} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="email">邮箱</Label>
        <Input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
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

export function SetupForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState(setupAction, null);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [nickname, setNickname] = useState("");
  const [lmp, setLmp] = useState("");
  const [eddInput, setEddInput] = useState("");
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
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="email">邮箱</Label>
          <Input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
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

      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "正在创建…" : "创建账号并开始"}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        首次使用需创建账号；之后其他设备可直接用该账号登录。
      </p>
    </form>
  );
}
