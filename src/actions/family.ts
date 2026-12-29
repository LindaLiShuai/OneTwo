"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { getDb } from "@/db";
import { familyMembers, memberAvatars, moduleGrants, pregnancies, users } from "@/db/schema";
import { findCredentialConflict } from "@/lib/account";
import { AVATAR_INVALID_ERROR, applyMemberAvatar, parseAvatarDataUrl } from "@/lib/avatar";
import { getFamilyMembers, requireViewer } from "@/lib/session";
import { isValidDateStr, todayStr } from "@/lib/dates";
import { parseLoginCredentials } from "@/lib/identifier";
import {
  FAMILY_MODULES,
  GENERATIONS,
  isModulePermission,
  type FamilyModule,
} from "@/lib/permissions";
import { parseBirthDateInput, parseGenderInput } from "@/lib/profile";
import type { ActionResult, CreateMemberInput, UpdateMemberInput } from "@/lib/action-types";

export async function createMember(input: CreateMemberInput): Promise<ActionResult> {
  const viewer = await requireViewer();
  if (!viewer.isOwner) return { ok: false, error: "仅主账号可以添加成员" };

  const name = (input.name ?? "").trim();
  const relation = (input.relation ?? "").trim() || "其他";
  const generation = Number(input.generation);
  const mod = input.module as FamilyModule;
  const password = input.password ?? "";

  if (!name) return { ok: false, error: "请填写称呼" };
  if (name.length > 20) return { ok: false, error: "称呼过长（最多 20 字）" };
  if (relation.length > 20) return { ok: false, error: "关系过长" };
  if (!(GENERATIONS as readonly number[]).includes(generation)) {
    return { ok: false, error: "辈分无效" };
  }
  if (!(FAMILY_MODULES as readonly string[]).includes(mod)) {
    return { ok: false, error: "模块类型无效" };
  }
  const credResult = parseLoginCredentials({
    idcard: input.idcard,
    phone: input.phone,
    email: input.email,
  });
  if (!credResult.ok) return { ok: false, error: credResult.error };
  const creds = credResult.value;
  if (password.length < 8) return { ok: false, error: "初始密码至少 8 位" };

  const genderResult = parseGenderInput(input.gender);
  if (!genderResult.ok) return { ok: false, error: genderResult.error };
  const birthResult = parseBirthDateInput(input.birthDate, todayStr());
  if (!birthResult.ok) return { ok: false, error: birthResult.error };
  const avatarRaw = input.avatar;
  const parsedAvatar = typeof avatarRaw === "string" ? parseAvatarDataUrl(avatarRaw) : null;
  if (typeof avatarRaw === "string" && !parsedAvatar) {
    return { ok: false, error: AVATAR_INVALID_ERROR };
  }

  let lmpDate: string | null = null;
  let nickname = "宝宝";
  if (mod === "pregnancy") {
    lmpDate = (input.lmpDate ?? "").trim();
    nickname = (input.nickname ?? "").trim() || "宝宝";
    if (!isValidDateStr(lmpDate)) return { ok: false, error: "请填写有效的末次月经日期" };
    if (lmpDate > todayStr()) return { ok: false, error: "末次月经日期不能晚于今天" };
    if (nickname.length > 20) return { ok: false, error: "宝宝小名过长" };
  }

  const db = getDb();
  const conflict = await findCredentialConflict({
    idcardHash: creds.idcard.hash,
    phoneHash: creds.phone?.hash ?? null,
    emailHash: creds.email?.hash ?? null,
  });
  if (conflict) return { ok: false, error: conflict };

  const passwordHash = await bcrypt.hash(password, 10);
  const [user] = await db
    .insert(users)
    .values({
      idcardHash: creds.idcard.hash,
      idcardMasked: creds.idcard.masked,
      phoneHash: creds.phone?.hash ?? null,
      phoneMasked: creds.phone?.masked ?? null,
      emailHash: creds.email?.hash ?? null,
      emailMasked: creds.email?.masked ?? null,
      passwordHash,
      displayName: name,
    })
    .returning();

  let pregnancyId: number | null = null;
  if (mod === "pregnancy" && lmpDate) {
    const [p] = await db
      .insert(pregnancies)
      .values({ userId: user.id, nickname, lmpDate })
      .returning();
    pregnancyId = p.id;
  }
  const avatarNow = new Date();
  const [member] = await db
    .insert(familyMembers)
    .values({
      userId: user.id,
      name,
      relation,
      generation,
      module: mod,
      role: "member",
      pregnancyId,
      gender: genderResult.value,
      birthDate: birthResult.value,
      avatarUpdatedAt: parsedAvatar ? avatarNow : null,
    })
    .returning();
  if (parsedAvatar && member) {
    await db.insert(memberAvatars).values({
      memberId: member.id,
      mime: parsedAvatar.mime,
      dataBase64: parsedAvatar.dataBase64,
      updatedAt: avatarNow,
    });
  }
  revalidatePath("/family");
  revalidatePath("/", "layout");
  return { ok: true, message: `已添加成员「${name}」` };
}

export async function updateMember(
  memberId: number,
  input: UpdateMemberInput
): Promise<ActionResult> {
  const viewer = await requireViewer();
  if (!viewer.isOwner) return { ok: false, error: "仅主账号可以管理成员" };
  const name = (input.name ?? "").trim();
  const relation = (input.relation ?? "").trim() || "其他";
  const generation = Number(input.generation);
  if (!name) return { ok: false, error: "请填写称呼" };
  if (name.length > 20) return { ok: false, error: "称呼过长（最多 20 字）" };
  if (relation.length > 20) return { ok: false, error: "关系过长" };
  if (!(GENERATIONS as readonly number[]).includes(generation)) {
    return { ok: false, error: "辈分无效" };
  }
  const genderResult = parseGenderInput(input.gender);
  if (!genderResult.ok) return { ok: false, error: genderResult.error };
  const birthResult = parseBirthDateInput(input.birthDate, todayStr());
  if (!birthResult.ok) return { ok: false, error: birthResult.error };
  if (typeof input.avatar === "string" && !parseAvatarDataUrl(input.avatar)) {
    return { ok: false, error: AVATAR_INVALID_ERROR };
  }

  const db = getDb();
  const [target] = await db
    .select()
    .from(familyMembers)
    .where(eq(familyMembers.id, memberId))
    .limit(1);
  if (!target) return { ok: false, error: "成员不存在" };
  await db
    .update(familyMembers)
    .set({
      name,
      relation,
      generation,
      gender: genderResult.value,
      birthDate: birthResult.value,
    })
    .where(eq(familyMembers.id, memberId));
  await db.update(users).set({ displayName: name }).where(eq(users.id, target.userId));
  await applyMemberAvatar(memberId, input.avatar);
  revalidatePath("/family");
  revalidatePath("/", "layout");
  return { ok: true, message: "成员信息已保存" };
}

export async function resetMemberPassword(
  memberId: number,
  newPassword: string
): Promise<ActionResult> {
  const viewer = await requireViewer();
  if (!viewer.isOwner) return { ok: false, error: "仅主账号可以重置成员密码" };
  if ((newPassword ?? "").length < 8) return { ok: false, error: "新密码至少 8 位" };
  const db = getDb();
  const [target] = await db
    .select()
    .from(familyMembers)
    .where(eq(familyMembers.id, memberId))
    .limit(1);
  if (!target) return { ok: false, error: "成员不存在" };
  const hash = await bcrypt.hash(newPassword, 10);
  await db.update(users).set({ passwordHash: hash }).where(eq(users.id, target.userId));
  return { ok: true, message: "密码已重置" };
}

export async function removeMember(memberId: number): Promise<ActionResult> {
  const viewer = await requireViewer();
  if (!viewer.isOwner) return { ok: false, error: "仅主账号可以移除成员" };
  const db = getDb();
  const [target] = await db
    .select()
    .from(familyMembers)
    .where(eq(familyMembers.id, memberId))
    .limit(1);
  if (!target) return { ok: false, error: "成员不存在" };
  if (target.role === "owner") return { ok: false, error: "不能移除主账号" };
  // 删除账号会级联删除成员、代记授权、孕期档案及全部记录
  await db.delete(users).where(eq(users.id, target.userId));
  revalidatePath("/family");
  revalidatePath("/", "layout");
  return { ok: true, message: `已移除成员「${target.name}」` };
}

/** 设置某成员某个模块可被哪些家庭成员代记（所有者本人或主账号可操作） */
export async function setMemberGrants(
  targetMemberId: number,
  module: string,
  granteeUserIds: number[]
): Promise<ActionResult> {
  const viewer = await requireViewer();
  const db = getDb();
  const [target] = await db
    .select()
    .from(familyMembers)
    .where(eq(familyMembers.id, targetMemberId))
    .limit(1);
  if (!target) return { ok: false, error: "成员不存在" };
  if (!viewer.isOwner && viewer.member.id !== target.id) {
    return { ok: false, error: "只有数据所有者本人或主账号可以设置代记权限" };
  }
  const targetModule = target.module as FamilyModule;
  if (!isModulePermission(targetModule, module)) return { ok: false, error: "权限项无效" };

  const members = await getFamilyMembers();
  const validUserIds = new Set(
    members.filter((m) => m.id !== target.id).map((m) => m.userId)
  );
  const ids = [
    ...new Set((granteeUserIds ?? []).map((x) => Number(x))),
  ].filter((id) => Number.isInteger(id) && validUserIds.has(id));

  await db.transaction(async (tx) => {
    await tx
      .delete(moduleGrants)
      .where(
        and(eq(moduleGrants.targetMemberId, target.id), eq(moduleGrants.module, module))
      );
    if (ids.length > 0) {
      await tx
        .insert(moduleGrants)
        .values(
          ids.map((uid) => ({
            targetMemberId: target.id,
            granteeUserId: uid,
            module,
          }))
        )
        .onConflictDoNothing();
    }
  });
  revalidatePath("/family");
  revalidatePath("/", "layout");
  return { ok: true, message: "代记权限已更新" };
}
