import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { AuthShell } from "@/components/auth-shell";
import { LoginForm } from "@/components/auth-forms";
import { getSessionUser } from "@/lib/session";

export const metadata: Metadata = { title: "登录" };

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <AuthShell title="欢迎回来" subtitle="登录后继续记录宝宝的成长">
          <p className="text-center text-sm text-muted-foreground">正在检查账号状态…</p>
        </AuthShell>
      }
    >
      <LoginGate />
    </Suspense>
  );
}

async function LoginGate() {
  await connection();
  // 已登录（且账号仍存在）直接回首页；账号被移除后残留的失效令牌继续展示登录表单
  const user = await getSessionUser();
  if (user) redirect(user.idcardHash ? "/" : "/complete-idcard");
  const existing = await getDb().select({ id: users.id }).from(users).limit(1);
  if (existing.length === 0) redirect("/setup");
  return (
    <AuthShell title="欢迎回来" subtitle="登录后继续记录宝宝的成长">
      <LoginForm />
    </AuthShell>
  );
}
