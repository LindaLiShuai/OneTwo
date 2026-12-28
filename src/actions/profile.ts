"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { getDb } from "@/db";
import { pregnancies, users } from "@/db/schema";
import { getActivePregnancy, requireUser } from "@/lib/session";
import { isValidDateStr, todayStr } from "@/lib/dates";
import type { ActionResult, ProfileInput } from "@/lib/action-types";

export async function updateProfile(input: ProfileInput): Promise<ActionResult> {
  const user = await requireUser();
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

  const db = getDb();
  const existing = await getActivePregnancy(user.id);
  if (existing) {
    await db
      .update(pregnancies)
      .set({
        nickname,
        lmpDate: input.lmpDate,
        heightCm: heightCm ?? null,
        prePregnancyWeightKg: preWeight ?? null,
      })
      .where(eq(pregnancies.id, existing.id));
  } else {
    await db.insert(pregnancies).values({
      userId: user.id,
      nickname,
      lmpDate: input.lmpDate,
      heightCm: heightCm ?? null,
      prePregnancyWeightKg: preWeight ?? null,
    });
  }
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
