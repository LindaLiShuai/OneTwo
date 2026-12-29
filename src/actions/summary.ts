"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { periodSummaries } from "@/db/schema";
import { requirePregnancyWrite } from "@/lib/session";
import { MAX_WEEK, MONTHS, monthOfWeek } from "@/lib/gestation";
import type { ActionResult } from "@/lib/action-types";

export async function saveSummary(
  periodType: "week" | "month",
  periodNumber: number,
  text: string
): Promise<ActionResult> {
  const guard = await requirePregnancyWrite("summaries");
  if (!guard.ok) return { ok: false, error: guard.error };
  const { pregnancy } = guard;
  if (periodType !== "week" && periodType !== "month") {
    return { ok: false, error: "类型无效" };
  }
  if (!Number.isInteger(periodNumber)) return { ok: false, error: "编号无效" };
  if (periodType === "week" && (periodNumber < 0 || periodNumber > MAX_WEEK)) {
    return { ok: false, error: "孕周超出范围" };
  }
  if (periodType === "month" && (periodNumber < 1 || periodNumber > MONTHS)) {
    return { ok: false, error: "孕月超出范围" };
  }
  const summaryText = text.trim();
  if (summaryText.length > 1000) return { ok: false, error: "总结过长（最多 1000 字）" };

  await getDb()
    .insert(periodSummaries)
    .values({
      pregnancyId: pregnancy.id,
      periodType,
      periodNumber,
      summaryText,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [
        periodSummaries.pregnancyId,
        periodSummaries.periodType,
        periodSummaries.periodNumber,
      ],
      set: { summaryText, updatedAt: new Date() },
    });

  if (periodType === "week") {
    revalidatePath(`/week/${periodNumber}`);
    revalidatePath(`/month/${monthOfWeek(periodNumber)}`);
  } else {
    revalidatePath(`/month/${periodNumber}`);
  }
  revalidatePath("/");
  return { ok: true, message: "总结已保存" };
}
