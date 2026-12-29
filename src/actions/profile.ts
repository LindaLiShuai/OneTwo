"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { getDb } from "@/db";
import { pregnancies, users } from "@/db/schema";
import { getMemberPregnancy, requireUser, requireViewer } from "@/lib/session";
import { isValidDateStr, todayStr } from "@/lib/dates";
import {
  detectIdentifierType,
  hashIdentifier,
  IDENTIFIER_HINT,
  maskIdentifier,
  normalizeIdentifier,
} from "@/lib/identifier";
import type { ActionResult, ProfileInput } from "@/lib/action-types";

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

export async function changePassword(current: string, next: string): Promise<ActionResult> {
  const user = await requireUser();
  const ok = await bcrypt.compare(current ?? "", user.passwordHash);
  if (!ok) return { ok: false, error: "当前密码不正确" };
  if ((next ?? "").length < 8) return { ok: false, error: "新密码至少 8 位" };
  const hash = await bcrypt.hash(next, 10);
  await getDb().update(users).set({ passwordHash: hash }).where(eq(users.id, user.id));
  return { ok: true, message: "密码已修改" };
}

/** 修改自己的登录账号（手机号 / 身份证号 / 邮箱），需验证当前密码 */
export async function updateLoginIdentifier(
  currentPassword: string,
  newIdentifier: string
): Promise<ActionResult> {
  const user = await requireUser();
  const raw = (newIdentifier ?? "").trim();
  if (raw.length > 100) return { ok: false, error: "登录账号过长" };
  if (!detectIdentifierType(raw)) {
    return { ok: false, error: `登录账号格式不正确，请填写${IDENTIFIER_HINT}` };
  }
  const ok = await bcrypt.compare(currentPassword ?? "", user.passwordHash);
  if (!ok) return { ok: false, error: "当前密码不正确" };

  const hash = hashIdentifier(normalizeIdentifier(raw));
  const db = getDb();
  const [dup] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.identifierHash, hash), ne(users.id, user.id)))
    .limit(1);
  if (dup) return { ok: false, error: "该登录账号已被其他成员使用" };

  await db
    .update(users)
    .set({ identifierHash: hash, identifierMasked: maskIdentifier(raw) })
    .where(eq(users.id, user.id));
  revalidatePath("/", "layout");
  return { ok: true, message: "登录账号已更新" };
}
