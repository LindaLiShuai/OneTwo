"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { getDb } from "@/db";
import { familyMembers, pregnancies, users } from "@/db/schema";
import { findCredentialConflict } from "@/lib/account";
import { AVATAR_INVALID_ERROR, applyMemberAvatar, parseAvatarDataUrl } from "@/lib/avatar";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/auth";
import { getMemberPregnancy, requireUser, requireViewer } from "@/lib/session";
import { isValidDateStr, todayStr } from "@/lib/dates";
import {
  hashIdentifier,
  IDCARD_FORMAT_ERROR,
  maskIdentifier,
  normalizeEmail,
  normalizeIdCard,
  normalizePhone,
} from "@/lib/identifier";
import { parseGenderInput } from "@/lib/profile";
import { birthdayFromIdCard, resolveBirthday } from "@/lib/birthday";
import type {
  ActionResult,
  ProfileInput,
  SelfProfileInput,
  UpdateLoginMethodsInput,
} from "@/lib/action-types";

/** 编辑自己（登录账号本人）的孕期档案 */
export async function updateProfile(input: ProfileInput): Promise<ActionResult> {
  const viewer = await requireViewer();
  if (viewer.member.module !== "pregnancy") {
    return { ok: false, error: "当前账号未启用孕期模块" };
  }
  const nickname = (input.nickname ?? "").trim() || "宝宝";
  if (nickname.length > 20) return { ok: false, error: "昵称过长（最多 20 字）" };
  if (!isValidDateStr(input.lmpDate)) return { ok: false, error: "末次月经日期无效" };
  if (input.lmpDate > todayStr()) return { ok: false, error: "末次月经日期不能晚于今天" };

  const heightCm = input.heightCm;
  const preWeight = input.prePregnancyWeightKg;
  if (heightCm != null && (!Number.isFinite(heightCm) || heightCm < 100 || heightCm > 230)) {
    return { ok: false, error: "身高应在 100–230 cm 之间" };
  }
  if (preWeight != null && (!Number.isFinite(preWeight) || preWeight < 25 || preWeight > 250)) {
    return { ok: false, error: "孕前体重应在 25–250 kg 之间" };
  }

  const pregnancy = await getMemberPregnancy(viewer.member);
  if (!pregnancy) {
    return { ok: false, error: "尚未建立孕期档案，请联系主账号处理" };
  }
  await getDb()
    .update(pregnancies)
    .set({
      nickname,
      lmpDate: input.lmpDate,
      heightCm: heightCm ?? null,
      prePregnancyWeightKg: preWeight ?? null,
    })
    .where(eq(pregnancies.id, pregnancy.id));
  revalidatePath("/", "layout");
  return { ok: true, message: "档案已保存" };
}

/** 编辑登录者本人的姓名、性别、出生日期与头像（展示在家族树中） */
export async function updateOwnProfile(input: SelfProfileInput): Promise<ActionResult> {
  const viewer = await requireViewer();
  const name = (input.name ?? "").trim();
  if (!name) return { ok: false, error: "请填写姓名或称呼" };
  if (name.length > 20) return { ok: false, error: "姓名过长（最多 20 字）" };
  const genderResult = parseGenderInput(input.gender);
  if (!genderResult.ok) return { ok: false, error: genderResult.error };
  const birthResult = resolveBirthday(
    {
      birthDate: input.birthDate,
      lunarBirthMonth: input.lunarBirthMonth,
      lunarBirthDay: input.lunarBirthDay,
      lunarBirthIsLeap: input.lunarBirthIsLeap,
    },
    todayStr()
  );
  if (!birthResult.ok) return { ok: false, error: birthResult.error };
  if (typeof input.avatar === "string" && !parseAvatarDataUrl(input.avatar)) {
    return { ok: false, error: AVATAR_INVALID_ERROR };
  }
  const db = getDb();
  await db
    .update(familyMembers)
    .set({ name, gender: genderResult.value, ...birthResult.value })
    .where(eq(familyMembers.id, viewer.member.id));
  await db.update(users).set({ displayName: name }).where(eq(users.id, viewer.user.id));
  await applyMemberAvatar(viewer.member.id, input.avatar);
  revalidatePath("/", "layout");
  return { ok: true, message: "个人资料已保存" };
}

export async function changePassword(current: string, next: string): Promise<ActionResult> {
  const user = await requireUser();
  const ok = await bcrypt.compare(current ?? "", user.passwordHash);
  if (!ok) return { ok: false, error: "当前密码不正确" };
  if ((next ?? "").length < 8) return { ok: false, error: "新密码至少 8 位" };
  const hash = await bcrypt.hash(next, 10);
  const [updated] = await getDb()
    .update(users)
    .set({ passwordHash: hash, sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(eq(users.id, user.id))
    .returning({ sessionVersion: users.sessionVersion });
  if (updated) {
    const token = await signSession(user.id, updated.sessionVersion);
    const store = await cookies();
    store.set(SESSION_COOKIE, token, sessionCookieOptions());
  }
  return { ok: true, message: "密码已修改，其他设备需重新登录" };
}

/** 修改自己的登录方式：身份证号必填，手机号/邮箱可选，填写则各自唯一；需验证当前密码 */
export async function updateLoginMethods(input: UpdateLoginMethodsInput): Promise<ActionResult> {
  const user = await requireUser();
  const currentPassword = input.currentPassword ?? "";
  if (!currentPassword) return { ok: false, error: "请输入当前密码" };
  const ok = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!ok) return { ok: false, error: "当前密码不正确" };

  const patch: {
    idcardHash?: string;
    idcardMasked?: string;
    phoneHash?: string | null;
    phoneMasked?: string | null;
    emailHash?: string | null;
    emailMasked?: string | null;
  } = {};
  const hashes: { idcardHash?: string; phoneHash?: string; emailHash?: string } = {};
  let idcardBirthday: {
    birthDate: string;
    lunarBirthMonth: number | null;
    lunarBirthDay: number | null;
    lunarBirthIsLeap: boolean;
  } | null = null;

  const idcardRaw = (input.idcard ?? "").trim();
  if (idcardRaw) {
    const idcard = normalizeIdCard(idcardRaw);
    if (!idcard) return { ok: false, error: IDCARD_FORMAT_ERROR };
    const hash = hashIdentifier(idcard);
    patch.idcardHash = hash;
    patch.idcardMasked = maskIdentifier(idcard);
    hashes.idcardHash = hash;
    const derived = birthdayFromIdCard(idcard, todayStr());
    if (derived) {
      idcardBirthday = {
        birthDate: derived.birthDate,
        lunarBirthMonth: derived.lunar?.month ?? null,
        lunarBirthDay: derived.lunar?.day ?? null,
        lunarBirthIsLeap: derived.lunar?.isLeap ?? false,
      };
    }
  }

  const phoneRaw = (input.phone ?? "").trim();
  if (phoneRaw) {
    const phone = normalizePhone(phoneRaw);
    if (!phone) return { ok: false, error: "手机号格式不正确" };
    const hash = hashIdentifier(phone);
    patch.phoneHash = hash;
    patch.phoneMasked = maskIdentifier(phone);
    hashes.phoneHash = hash;
  } else if (input.clearPhone) {
    patch.phoneHash = null;
    patch.phoneMasked = null;
  }

  const emailRaw = (input.email ?? "").trim();
  if (emailRaw) {
    const email = normalizeEmail(emailRaw);
    if (!email) return { ok: false, error: "邮箱格式不正确" };
    const hash = hashIdentifier(email);
    patch.emailHash = hash;
    patch.emailMasked = maskIdentifier(email);
    hashes.emailHash = hash;
  } else if (input.clearEmail) {
    patch.emailHash = null;
    patch.emailMasked = null;
  }

  if (Object.keys(patch).length === 0) {
    return { ok: false, error: "请填写要绑定的登录方式，或选择解除绑定" };
  }

  const conflict = await findCredentialConflict(hashes, user.id);
  if (conflict) return { ok: false, error: conflict };

  const db = getDb();
  await db.update(users).set(patch).where(eq(users.id, user.id));
  if (idcardBirthday) {
    await db
      .update(familyMembers)
      .set(idcardBirthday)
      .where(eq(familyMembers.userId, user.id));
  }
  revalidatePath("/", "layout");
  return { ok: true, message: idcardBirthday ? "登录方式已更新，生日已按身份证号回填" : "登录方式已更新" };
}
