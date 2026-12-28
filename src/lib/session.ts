import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { pregnancies, users, type Pregnancy, type User } from "@/db/schema";
import { SESSION_COOKIE, verifySessionToken } from "./auth";

export async function getSessionUser(): Promise<User | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const uid = await verifySessionToken(token);
  if (!uid) return null;
  const db = getDb();
  const rows = await db.select().from(users).where(eq(users.id, uid)).limit(1);
  return rows[0] ?? null;
}

export async function requireUser(): Promise<User> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function getActivePregnancy(userId: number): Promise<Pregnancy | null> {
  const db = getDb();
  const rows = await db
    .select()
    .from(pregnancies)
    .where(eq(pregnancies.userId, userId))
    .orderBy(asc(pregnancies.id))
    .limit(1);
  return rows[0] ?? null;
}

export interface SessionContext {
  user: User;
  pregnancy: Pregnancy;
}

/** 需要已登录且已有孕期档案的页面使用 */
export async function requireSession(): Promise<SessionContext> {
  const user = await requireUser();
  const pregnancy = await getActivePregnancy(user.id);
  if (!pregnancy) redirect("/settings?setup=1");
  return { user, pregnancy };
}
