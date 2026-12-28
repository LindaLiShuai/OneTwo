"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { pregnancies, users } from "@/db/schema";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/auth";
import { isValidDateStr, todayStr } from "@/lib/dates";
import { lmpFromEdd } from "@/lib/gestation";
import type { AuthFormState } from "@/lib/action-types";

export async function setupAction(
  _prev: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const db = getDb();
  try {
    const existing = await db.select({ id: users.id }).from(users).limit(1);
    if (existing.length > 0) return { error: "系统已初始化，请直接登录" };

    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const password = String(formData.get("password") ?? "");
    const confirm = String(formData.get("confirm") ?? "");
    const displayName = String(formData.get("displayName") ?? "").trim();
    const nickname = String(formData.get("nickname") ?? "").trim() || "宝宝";
    let lmpDate = String(formData.get("lmpDate") ?? "").trim();
    const eddInput = String(formData.get("eddDate") ?? "").trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "邮箱格式不正确" };
    if (password.length < 8) return { error: "密码至少 8 位" };
    if (password !== confirm) return { error: "两次输入的密码不一致" };
    if (!lmpDate && eddInput) {
      if (!isValidDateStr(eddInput)) return { error: "预产期格式不正确" };
      lmpDate = lmpFromEdd(eddInput);
    }
    if (!isValidDateStr(lmpDate)) return { error: "请填写有效的末次月经日期（或预产期）" };
    if (lmpDate > todayStr()) return { error: "末次月经日期不能晚于今天" };
    if (nickname.length > 20) return { error: "昵称过长" };
    if (displayName.length > 30) return { error: "称呼过长" };

    const passwordHash = await bcrypt.hash(password, 10);
    const [user] = await db
      .insert(users)
      .values({ email, passwordHash, displayName: displayName || null })
      .returning();
    await db.insert(pregnancies).values({ userId: user.id, nickname, lmpDate });

    const token = await signSession(user.id);
    const store = await cookies();
    store.set(SESSION_COOKIE, token, sessionCookieOptions());
  } catch (e) {
    console.error(e);
    return { error: "初始化失败，请稍后重试" };
  }
  redirect("/");
}

export async function loginAction(
  _prev: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "请输入邮箱和密码" };

  try {
    const db = getDb();
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!user) return { error: "邮箱或密码错误" };
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) return { error: "邮箱或密码错误" };

    const token = await signSession(user.id);
    const store = await cookies();
    store.set(SESSION_COOKIE, token, sessionCookieOptions());
  } catch (e) {
    console.error(e);
    return { error: "登录失败，请稍后重试" };
  }
  redirect("/");
}

export async function logoutAction(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  redirect("/login");
}
