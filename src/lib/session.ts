import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  familyMembers,
  moduleGrants,
  pregnancies,
  users,
  type FamilyMember,
  type Pregnancy,
  type User,
} from "@/db/schema";
import { SESSION_COOKIE, verifySessionToken } from "./auth";
import { NO_PERM_ERROR, type PermissionKey } from "./permissions";

export const VIEW_COOKIE = "pt_view";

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
  if (!user.idcardHash) redirect("/complete-idcard");
  return user;
}

export async function getMemberByUserId(userId: number): Promise<FamilyMember | null> {
  const rows = await getDb()
    .select()
    .from(familyMembers)
    .where(eq(familyMembers.userId, userId))
    .limit(1);
  return rows[0] ?? null;
}

export async function getMemberById(id: number): Promise<FamilyMember | null> {
  const rows = await getDb()
    .select()
    .from(familyMembers)
    .where(eq(familyMembers.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function getFamilyMembers(): Promise<FamilyMember[]> {
  return getDb().select().from(familyMembers).orderBy(asc(familyMembers.id));
}

export interface Viewer {
  user: User;
  member: FamilyMember;
  isOwner: boolean;
}

export interface ViewContext extends Viewer {
  /** 当前正在查看的成员（默认是自己，可通过顶部切换器切换） */
  target: FamilyMember;
  isSelf: boolean;
}

export async function requireViewer(): Promise<Viewer> {
  const user = await requireUser();
  const member = await getMemberByUserId(user.id);
  if (!member) {
    throw new Error("账号未绑定家庭成员，请先执行数据库迁移或联系主账号");
  }
  return { user, member, isOwner: member.role === "owner" };
}

/** 解析当前查看的成员（pt_view cookie）；非法或失效时回退为登录者本人 */
export async function requireView(): Promise<ViewContext> {
  const viewer = await requireViewer();
  const store = await cookies();
  const raw = store.get(VIEW_COOKIE)?.value;
  const id = raw ? Number(raw) : NaN;
  let target = viewer.member;
  if (Number.isInteger(id) && id > 0 && id !== viewer.member.id) {
    const found = await getMemberById(id);
    if (found) target = found;
  }
  return { ...viewer, target, isSelf: target.id === viewer.member.id };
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

export async function getMemberPregnancy(member: FamilyMember): Promise<Pregnancy | null> {
  if (member.module !== "pregnancy") return null;
  if (member.pregnancyId) {
    const rows = await getDb()
      .select()
      .from(pregnancies)
      .where(eq(pregnancies.id, member.pregnancyId))
      .limit(1);
    if (rows[0]) return rows[0];
  }
  return getActivePregnancy(member.userId);
}

/** 主账号全权；本人可写自己的数据；其他成员需被授予对应模块的权限 */
export async function canWrite(
  viewer: Viewer,
  target: FamilyMember,
  perm: PermissionKey
): Promise<boolean> {
  if (viewer.isOwner) return true;
  if (viewer.member.id === target.id) return true;
  const rows = await getDb()
    .select({ id: moduleGrants.id })
    .from(moduleGrants)
    .where(
      and(
        eq(moduleGrants.targetMemberId, target.id),
        eq(moduleGrants.granteeUserId, viewer.user.id),
        eq(moduleGrants.module, perm)
      )
    )
    .limit(1);
  return rows.length > 0;
}

export type Guard<T> = ({ ok: true } & T) | { ok: false; error: string };

/** Server Action 守卫：当前查看的孕期成员 + 该模块的写权限 */
export async function requirePregnancyWrite(
  perm: PermissionKey
): Promise<Guard<{ ctx: ViewContext; pregnancy: Pregnancy }>> {
  const ctx = await requireView();
  if (ctx.target.module !== "pregnancy") {
    return { ok: false, error: "当前成员未启用孕期模块" };
  }
  const pregnancy = await getMemberPregnancy(ctx.target);
  if (!pregnancy) return { ok: false, error: "尚未建立孕期档案" };
  if (!(await canWrite(ctx, ctx.target, perm))) return { ok: false, error: NO_PERM_ERROR };
  return { ok: true, ctx, pregnancy };
}

/** Server Action 守卫：当前查看的常规模块成员 + 该模块的写权限 */
export async function requireGeneralWrite(
  perm: PermissionKey
): Promise<Guard<{ ctx: ViewContext; member: FamilyMember }>> {
  const ctx = await requireView();
  if (ctx.target.module !== "general") {
    return { ok: false, error: "当前成员未启用常规指标模块" };
  }
  if (!(await canWrite(ctx, ctx.target, perm))) return { ok: false, error: NO_PERM_ERROR };
  return { ok: true, ctx, member: ctx.target };
}
