"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { checkupSchedule, checkupStatuses } from "@/db/schema";
import { requirePregnancyWrite } from "@/lib/session";
import { MAX_WEEK, monthOfWeek } from "@/lib/gestation";
import { CHECKUP_STATUS_LABELS } from "@/lib/constants";
import type { ActionResult } from "@/lib/action-types";

export async function setCheckupStatus(scheduleId: number, status: string): Promise<ActionResult> {
  const guard = await requirePregnancyWrite("checkups_status");
  if (!guard.ok) return { ok: false, error: guard.error };
  const { pregnancy } = guard;
  if (!(status in CHECKUP_STATUS_LABELS)) return { ok: false, error: "状态无效" };
  const db = getDb();
  const [sched] = await db
    .select()
    .from(checkupSchedule)
    .where(eq(checkupSchedule.id, scheduleId))
    .limit(1);
  if (!sched) return { ok: false, error: "产检项目不存在" };

  await db
    .insert(checkupStatuses)
    .values({ pregnancyId: pregnancy.id, scheduleId, status, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: [checkupStatuses.pregnancyId, checkupStatuses.scheduleId],
      set: { status, updatedAt: new Date() },
    });

  revalidatePath("/checkups");
  revalidatePath("/");
  const wEnd = Math.min(sched.weekEnd, MAX_WEEK);
  for (let w = Math.max(0, sched.weekStart); w <= wEnd; w++) revalidatePath(`/week/${w}`);
  for (let m = monthOfWeek(sched.weekStart); m <= monthOfWeek(wEnd); m++) {
    revalidatePath(`/month/${m}`);
  }
  return { ok: true };
}
