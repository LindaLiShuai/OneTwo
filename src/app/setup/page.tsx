import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { AuthShell } from "@/components/auth-shell";
import { SetupForm } from "@/components/auth-forms";
import { todayStr } from "@/lib/dates";
import { getSessionUser } from "@/lib/session";

export const metadata: Metadata = { title: "初始化" };

export default function SetupPage() {
  return (
    <Suspense
      fallback={
        <AuthShell
          title="创建账号与孕期档案"
          subtitle="只需填一次末次月经日期，之后所有孕周、孕月和产检提醒都会自动推算"
        >
          <p className="text-center text-sm text-muted-foreground">正在检查账号状态…</p>
        </AuthShell>
      }
    >
      <SetupGate />
    </Suspense>
  );
}

async function SetupGate() {
  await connection();
  const user = await getSessionUser();
  if (user) redirect(user.idcardHash ? "/" : "/complete-idcard");
  const existing = await getDb().select({ id: users.id }).from(users).limit(1);
  if (existing.length > 0) redirect("/login");
  return (
    <AuthShell
      title="创建账号与孕期档案"
      subtitle="只需填一次末次月经日期，之后所有孕周、孕月和产检提醒都会自动推算"
    >
      <SetupForm today={todayStr()} />
    </AuthShell>
  );
}
