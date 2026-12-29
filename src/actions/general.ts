"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { generalRecords, medications } from "@/db/schema";
import { requireGeneralWrite } from "@/lib/session";
import { isValidDateStr } from "@/lib/dates";
import type { ActionResult, GeneralMetricsInput, MedicationInput } from "@/lib/action-types";

function chk(
  v: unknown,
  label: string,
  min: number,
  max: number,
  int = false
): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`${label}格式不正确`);
  if (int && !Number.isInteger(v)) throw new Error(`${label}应为整数`);
  if (v < min || v > max) throw new Error(`${label}超出合理范围（${min}–${max}）`);
  return v;
}

function revalidateGeneralPaths(date: string) {
  revalidatePath(`/day/${date}`);
  revalidatePath("/trends");
  revalidatePath("/");
  revalidatePath("/family");
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function saveGeneralMetrics(
  date: string,
  input: GeneralMetricsInput
): Promise<ActionResult> {
  const guard = await requireGeneralWrite("general_metrics");
  if (!guard.ok) return { ok: false, error: guard.error };
  if (!isValidDateStr(date)) return { ok: false, error: "日期无效" };
  try {
    const data = {
      weightKg: chk(input.weightKg, "体重", 20, 250),
      bpSystolic: chk(input.bpSystolic, "收缩压", 50, 260, true),
      bpDiastolic: chk(input.bpDiastolic, "舒张压", 30, 180, true),
      glucoseFasting: chk(input.glucoseFasting, "空腹血糖", 0.5, 40),
      glucosePostprandial: chk(input.glucosePostprandial, "餐后血糖", 0.5, 40),
      heartRate: chk(input.heartRate, "心率", 30, 220, true),
      temperatureC: chk(input.temperatureC, "体温", 34, 43),
      spo2: chk(input.spo2, "血氧饱和度", 50, 100, true),
      sleepHours: chk(input.sleepHours, "睡眠时长", 0, 24),
      sleepQuality: chk(input.sleepQuality, "睡眠质量", 1, 3, true),
    };
    if (
      data.bpSystolic != null &&
      data.bpDiastolic != null &&
      data.bpSystolic <= data.bpDiastolic
    ) {
      return { ok: false, error: "收缩压应高于舒张压" };
    }
    const notes = (input.notes ?? "").trim();
    if (notes.length > 2000) return { ok: false, error: "备注过长（最多 2000 字）" };

    const db = getDb();
    const memberId = guard.member.id;
    const [existing] = await db
      .select({ id: generalRecords.id })
      .from(generalRecords)
      .where(and(eq(generalRecords.memberId, memberId), eq(generalRecords.date, date)))
      .limit(1);
    const values = { ...data, notes: notes || null, updatedAt: new Date() };
    if (existing) {
      await db.update(generalRecords).set(values).where(eq(generalRecords.id, existing.id));
    } else {
      await db.insert(generalRecords).values({ memberId, date, ...values });
    }
    revalidateGeneralPaths(date);
    return { ok: true, message: "指标已保存" };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "保存失败" };
  }
}

export async function addMedication(
  date: string,
  input: MedicationInput
): Promise<ActionResult> {
  const guard = await requireGeneralWrite("medications");
  if (!guard.ok) return { ok: false, error: guard.error };
  if (!isValidDateStr(date)) return { ok: false, error: "日期无效" };
  const name = (input.name ?? "").trim();
  if (!name) return { ok: false, error: "请填写药品名称" };
  if (name.length > 40) return { ok: false, error: "药品名称过长（最多 40 字）" };
  const dose = (input.dose ?? "").trim();
  if (dose.length > 60) return { ok: false, error: "剂量过长（最多 60 字）" };
  const time = (input.time ?? "").trim();
  if (time && !TIME_RE.test(time)) return { ok: false, error: "用药时间格式不正确" };
  const note = (input.note ?? "").trim();
  if (note.length > 200) return { ok: false, error: "备注过长（最多 200 字）" };

  await getDb()
    .insert(medications)
    .values({
      memberId: guard.member.id,
      date,
      name,
      dose: dose || null,
      time: time || null,
      note: note || null,
    });
  revalidateGeneralPaths(date);
  return { ok: true, message: "用药已记录" };
}

export async function deleteMedication(id: number): Promise<ActionResult> {
  const guard = await requireGeneralWrite("medications");
  if (!guard.ok) return { ok: false, error: guard.error };
  const db = getDb();
  const [row] = await db
    .select({ id: medications.id, date: medications.date })
    .from(medications)
    .where(and(eq(medications.id, id), eq(medications.memberId, guard.member.id)))
    .limit(1);
  if (!row) return { ok: false, error: "记录不存在" };
  await db.delete(medications).where(eq(medications.id, id));
  revalidateGeneralPaths(row.date);
  return { ok: true, message: "已删除" };
}
