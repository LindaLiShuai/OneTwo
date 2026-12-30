"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { familyMembers, memberAvatars, pregnancies, users } from "@/db/schema";
import { findCredentialConflict, findUserByIdentifier } from "@/lib/account";
import { AVATAR_INVALID_ERROR, parseAvatarDataUrl } from "@/lib/avatar";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/auth";
import { isValidDateStr, todayStr } from "@/lib/dates";
import { lmpFromEdd } from "@/lib/gestation";
import {
  detectIdentifierType,
  hashIdentifier,
  IDCARD_FORMAT_ERROR,
  IDENTIFIER_HINT,
  maskIdentifier,
  normalizeIdCard,
  parseLoginCredentials,
} from "@/lib/identifier";
import { parseGenderInput } from "@/lib/profile";
import { birthdayFromIdCard, resolveBirthday } from "@/lib/birthday";
import {
  checkLoginRateLimit,
  clearLoginFailures,
  getLoginRateLimitKeys,
  rateLimitMessage,
  recordLoginFailure,
} from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/session";
import { isValidSetupToken, setupTokenMode } from "@/lib/setup-token";
import type { AuthFormState } from "@/lib/action-types";

function collectErrorText(error: unknown, depth = 0): string {
  if (!error || depth > 4) return "";
  if (typeof error === "string") return error;
  if (error instanceof Error) {
    const cause = (error as { cause?: unknown }).cause;
    return `${error.message} ${collectErrorText(cause, depth + 1)}`;
  }
  if (typeof error === "object") {
    const e = error as { message?: unknown; detail?: unknown; constraint?: unknown };
    return [e.message, e.detail, e.constraint]
      .filter((v): v is string => typeof v === "string")
      .join(" ");
  }
  return "";
}

function hasPgErrorCode(error: unknown, code: string, depth = 0): boolean {
  if (!error || typeof error !== "object" || depth > 4) return false;
  const e = error as { code?: unknown; cause?: unknown };
  if (e.code === code) return true;
  return hasPgErrorCode(e.cause, code, depth + 1);
}

export async function setupAction(
  _prev: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const db = getDb();
  try {
    const existing = await db.select({ id: users.id }).from(users).limit(1);
    if (existing.length > 0) return { error: "系统已初始化，请直接登录" };

    const tokenMode = setupTokenMode();
    if (tokenMode === "missing") {
      return { error: "服务器尚未配置初始化令牌（SETUP_TOKEN），暂时无法初始化" };
    }
    const requestHeaders = await headers();
    const { identifierKey: setupIdentifierKey, ipKey: setupIpKey } = getLoginRateLimitKeys(
      "__setup__",
      requestHeaders
    );
    const limit = checkLoginRateLimit(setupIdentifierKey, setupIpKey);
    if (!limit.allowed) return { error: rateLimitMessage(limit.retryAfterMs) };
    if (tokenMode === "configured") {
      const setupToken = String(formData.get("setupToken") ?? "");
      if (!isValidSetupToken(setupToken, process.env.SETUP_TOKEN ?? "")) {
        recordLoginFailure(setupIdentifierKey, setupIpKey);
        return { error: "初始化令牌不正确" };
      }
    }

    const password = String(formData.get("password") ?? "");
    const confirm = String(formData.get("confirm") ?? "");
    const displayName = String(formData.get("displayName") ?? "").trim();
    const memberName = String(formData.get("memberName") ?? "").trim() || displayName || "我";
    const moduleRaw = String(formData.get("module") ?? "pregnancy");
    const isPregnancy = moduleRaw !== "general";
    const nickname = String(formData.get("nickname") ?? "").trim() || "宝宝";
    let lmpDate = String(formData.get("lmpDate") ?? "").trim();
    const eddInput = String(formData.get("eddDate") ?? "").trim();
    const genderResult = parseGenderInput(formData.get("gender"));
    if (!genderResult.ok) return { error: genderResult.error };
    const birthResult = resolveBirthday(
      {
        birthDate: formData.get("birthDate"),
        lunarBirthMonth: formData.get("lunarBirthMonth"),
        lunarBirthDay: formData.get("lunarBirthDay"),
        lunarBirthIsLeap: formData.get("lunarBirthIsLeap"),
      },
      todayStr(),
      String(formData.get("idcard") ?? "")
    );
    if (!birthResult.ok) return { error: birthResult.error };
    const avatarRaw = String(formData.get("avatar") ?? "").trim();
    const avatar = avatarRaw ? parseAvatarDataUrl(avatarRaw) : null;
    if (avatarRaw && !avatar) return { error: AVATAR_INVALID_ERROR };

    const credResult = parseLoginCredentials({
      idcard: formData.get("idcard"),
      phone: formData.get("phone"),
      email: formData.get("email"),
    });
    if (!credResult.ok) return { error: credResult.error };
    const creds = credResult.value;

    if (password.length < 8) return { error: "密码至少 8 位" };
    if (password !== confirm) return { error: "两次输入的密码不一致" };
    if (memberName.length > 20) return { error: "称呼过长" };
    if (displayName.length > 30) return { error: "称呼过长" };
    if (isPregnancy) {
      if (!lmpDate && eddInput) {
        if (!isValidDateStr(eddInput)) return { error: "预产期格式不正确" };
        lmpDate = lmpFromEdd(eddInput);
      }
      if (!isValidDateStr(lmpDate)) return { error: "请填写有效的末次月经日期（或预产期）" };
      if (lmpDate > todayStr()) return { error: "末次月经日期不能晚于今天" };
      if (nickname.length > 20) return { error: "昵称过长" };
    }

    const conflict = await findCredentialConflict({
      idcardHash: creds.idcard.hash,
      phoneHash: creds.phone?.hash ?? null,
      emailHash: creds.email?.hash ?? null,
    });
    if (conflict) return { error: conflict };

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await db.transaction(async (tx) => {
      const inside = await tx.select({ id: users.id }).from(users).limit(1);
      if (inside.length > 0) return { status: "exists" as const };
      const [user] = await tx
        .insert(users)
        .values({
          idcardHash: creds.idcard.hash,
          idcardMasked: creds.idcard.masked,
          phoneHash: creds.phone?.hash ?? null,
          phoneMasked: creds.phone?.masked ?? null,
          emailHash: creds.email?.hash ?? null,
          emailMasked: creds.email?.masked ?? null,
          passwordHash,
          displayName: displayName || memberName,
        })
        .returning();

      let pregnancyId: number | null = null;
      if (isPregnancy) {
        const [pregnancy] = await tx
          .insert(pregnancies)
          .values({ userId: user.id, nickname, lmpDate })
          .returning();
        pregnancyId = pregnancy.id;
      }
      const [member] = await tx
        .insert(familyMembers)
        .values({
          userId: user.id,
          name: memberName,
          relation: "本人",
          generation: 0,
          module: isPregnancy ? "pregnancy" : "general",
          role: "owner",
          pregnancyId,
          gender: genderResult.value,
          ...birthResult.value,
          avatarUpdatedAt: avatar ? new Date() : null,
        })
        .returning({ id: familyMembers.id });
      if (avatar) {
        await tx
          .insert(memberAvatars)
          .values({ memberId: member.id, mime: avatar.mime, dataBase64: avatar.dataBase64 });
      }
      return { status: "created" as const, user };
    });
    if (result.status === "exists") return { error: "系统已初始化，请直接登录" };

    clearLoginFailures(setupIdentifierKey);
    const token = await signSession(result.user.id, result.user.sessionVersion);
    const store = await cookies();
    store.set(SESSION_COOKIE, token, sessionCookieOptions());
  } catch (e) {
    const errorText = collectErrorText(e);
    if (errorText.includes("family_members_single_owner_uq")) {
      return { error: "系统已初始化，请直接登录" };
    }
    if (hasPgErrorCode(e, "23505")) {
      return { error: "账号信息已存在，请刷新后重试" };
    }
    console.error(e);
    return { error: "初始化失败，请稍后重试" };
  }
  redirect("/");
}

export async function loginAction(
  _prev: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const identifierRaw = String(formData.get("identifier") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!identifierRaw || !password) return { error: "请输入登录账号和密码" };

  let target = "/";
  try {
    const requestHeaders = await headers();
    const { identifierKey, ipKey } = getLoginRateLimitKeys(identifierRaw, requestHeaders);
    const limit = checkLoginRateLimit(identifierKey, ipKey);
    if (!limit.allowed) return { error: rateLimitMessage(limit.retryAfterMs) };

    if (!detectIdentifierType(identifierRaw)) {
      recordLoginFailure(identifierKey, ipKey);
      return { error: `登录账号格式不正确，请输入${IDENTIFIER_HINT}` };
    }
    const user = await findUserByIdentifier(identifierRaw);
    if (!user) {
      recordLoginFailure(identifierKey, ipKey);
      return { error: "账号或密码错误" };
    }
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      recordLoginFailure(identifierKey, ipKey);
      return { error: "账号或密码错误" };
    }
    clearLoginFailures(identifierKey);

    const token = await signSession(user.id, user.sessionVersion);
    const store = await cookies();
    store.set(SESSION_COOKIE, token, sessionCookieOptions());
    target = user.idcardHash ? "/" : "/complete-idcard";
  } catch (e) {
    console.error(e);
    return { error: "登录失败，请稍后重试" };
  }
  redirect(target);
}

/** 存量账号登录后补填身份证号（必填且唯一） */
export async function completeIdcardAction(
  _prev: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const user = await getSessionUser();
  if (!user) return { error: "登录状态已失效，请重新登录" };

  const idcardRaw = String(formData.get("idcard") ?? "").trim();
  if (!idcardRaw) return { error: "请填写身份证号" };
  const normalized = normalizeIdCard(idcardRaw);
  if (!normalized) return { error: IDCARD_FORMAT_ERROR };

  try {
    const hash = hashIdentifier(normalized);
    const conflict = await findCredentialConflict({ idcardHash: hash }, user.id);
    if (conflict) return { error: conflict };
    const derived = birthdayFromIdCard(normalized, todayStr());
    const db = getDb();
    await db
      .update(users)
      .set({ idcardHash: hash, idcardMasked: maskIdentifier(normalized) })
      .where(eq(users.id, user.id));
    if (derived) {
      await db
        .update(familyMembers)
        .set({
          birthDate: derived.birthDate,
          lunarBirthMonth: derived.lunar?.month ?? null,
          lunarBirthDay: derived.lunar?.day ?? null,
          lunarBirthIsLeap: derived.lunar?.isLeap ?? false,
        })
        .where(eq(familyMembers.userId, user.id));
    }
  } catch (e) {
    console.error(e);
    return { error: "保存失败，请稍后重试" };
  }
  revalidatePath("/", "layout");
  redirect("/");
}

export async function logoutAction(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.delete("pt_view");
  redirect("/login");
}
