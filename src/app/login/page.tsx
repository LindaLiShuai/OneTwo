import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { AuthShell } from "@/components/auth-shell";
import { LoginForm } from "@/components/auth-forms";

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
  const existing = await getDb().select({ id: users.id }).from(users).limit(1);
  if (existing.length === 0) redirect("/setup");
  return (
    <AuthShell title="欢迎回来" subtitle="登录后继续记录宝宝的成长">
      <LoginForm />
    </AuthShell>
  );
}
