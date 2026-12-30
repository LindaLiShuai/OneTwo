import { and, asc, desc, eq, gte, inArray, isNotNull, lt, lte } from "drizzle-orm";
import { getDb } from "@/db";
import * as t from "@/db/schema";
import type {
  Checkup,
  CheckupScheduleItem,
  DayRecord,
  FamilyMember,
  Food,
  GeneralRecord,
  Medication,
  Pregnancy,
} from "@/db/schema";
import { addDays, eachDay } from "./dates";
import { effectiveLunarBirthday } from "./birthday";
import {
  MAX_WEEK,
  calcEdd,
  gestAgeAt,
  monthRange,
  monthOfWeek,
  trimesterOfMonth,
  weekOfDate,
  weekRange,
  weeksOfMonth,
  type GestAge,
  type Trimester,
} from "./gestation";
import { BP_WARN_DIASTOLIC, BP_WARN_SYSTOLIC, NUTRIENTS } from "./constants";
import { formatAge, relationToViewer } from "./kinship";
import {
  getEnabledMetrics,
  hasEnabledGeneralContent,
  type GeneralMetricKey,
} from "./metrics";
import { bmiOf, categoryOfBmi, weightGainBand, type WeightCategory } from "./weight";
import { round1 } from "./utils";

export interface MealItemView {
  id: number;
  foodId: number | null;
  foodName: string;
  safetyFlag: string;
  safetyNote: string | null;
  nutrientTags: string[];
  category: string | null;
}

export interface MealView {
  id: number;
  mealType: string;
  items: MealItemView[];
}

export interface DayBundle {
  date: string;
  record: DayRecord | null;
  meals: MealView[];
}

export interface PeriodStats {
  recordedDays: number;
  weight: {
    first: number | null;
    last: number | null;
    change: number | null;
    count: number;
    lastDate: string | null;
  };
  bp: {
    avgSys: number | null;
    avgDia: number | null;
    maxSys: number | null;
    maxDia: number | null;
    count: number;
    highCount: number;
  };
  glucose: { avgFasting: number | null; avgPost: number | null; fastCount: number; postCount: number };
  fetal: { totalCount: number; daysCounted: number; avgPerDay: number | null; totalMinutes: number };
  sleep: { avgHours: number | null; count: number; avgQuality: number | null };
  mood: { avg: number | null; count: number };
  symptoms: {
    nauseaDays: number;
    nauseaMax: number;
    fatigueDays: number;
    fatigueMax: number;
    edemaDays: number;
    edemaMax: number;
  };
  foods: {
    distinct: string[];
    safetyIssues: { name: string; flag: string; note: string | null }[];
    mealDays: number;
  };
  nutrientDays: Record<string, number>;
  notesDays: number;
}

export interface ScheduleWithStatus extends CheckupScheduleItem {
  status: string;
  scheduledDate: string | null;
}

export interface WeekData {
  week: number;
  range: { start: string; end: string };
  month: number;
  bundles: DayBundle[];
  stats: PeriodStats;
  prevWeight: { weightKg: number; date: string } | null;
  schedule: ScheduleWithStatus[];
  checkups: Checkup[];
  summary: string;
}

export interface WeekBrief {
  week: number;
  range: { start: string; end: string };
  stats: PeriodStats;
  summaryText: string;
}

export interface WeightEval {
  bmi: number;
  category: WeightCategory;
  weightKg: number;
  date: string;
  week: number;
  gain: number;
  band: { low: number; high: number };
  status: "low" | "ok" | "high";
}

export interface MonthData {
  month: number;
  range: { start: string; end: string; weekStart: number; weekEnd: number };
  stats: PeriodStats;
  weeks: WeekBrief[];
  schedule: ScheduleWithStatus[];
  nextSchedule: ScheduleWithStatus[];
  checkups: Checkup[];
  summary: string;
  weightEval: WeightEval | null;
  hasWeightProfile: boolean;
}

export interface DashboardData {
  today: string;
  age: GestAge;
  edd: string;
  daysLeft: number;
  week: number;
  month: number;
  trimester: Trimester;
  weekData: WeekData | null;
  monthData: MonthData | null;
  upcoming: ScheduleWithStatus[];
  todayRecorded: boolean;
}

export interface TrendsData {
  weightPoints: { date: string; weight: number; low: number | null; high: number | null }[];
  bpPoints: { date: string; sys: number; dia: number }[];
  glucosePoints: { date: string; fasting: number | null; post: number | null }[];
  fetalPoints: { date: string; count: number }[];
  hcgPoints: { date: string; value: number }[];
  progesteronePoints: { date: string; value: number }[];
  profile: { bmi: number; categoryLabel: string; preWeightKg: number } | null;
}

/* ---------------------------- 基础查询 ---------------------------- */

export async function getFoods(): Promise<Food[]> {
  return getDb().select().from(t.foods).orderBy(asc(t.foods.id));
}

async function fetchMealsForRecords(recordIds: number[]): Promise<Map<number, MealView[]>> {
  const map = new Map<number, MealView[]>();
  if (recordIds.length === 0) return map;
  const db = getDb();
  const mealRows = await db.select().from(t.meals).where(inArray(t.meals.dayRecordId, recordIds));
  if (mealRows.length === 0) return map;

  const itemRows = await db
    .select({
      id: t.mealItems.id,
      mealId: t.mealItems.mealId,
      foodId: t.mealItems.foodId,
      foodName: t.mealItems.foodName,
      safetyFlag: t.foods.safetyFlag,
      safetyNote: t.foods.safetyNote,
      nutrientTags: t.foods.nutrientTags,
      category: t.foods.category,
    })
    .from(t.mealItems)
    .leftJoin(t.foods, eq(t.mealItems.foodId, t.foods.id))
    .where(inArray(t.mealItems.mealId, mealRows.map((m) => m.id)))
    .orderBy(asc(t.mealItems.id));

  const itemsByMeal = new Map<number, MealItemView[]>();
  for (const r of itemRows) {
    const list = itemsByMeal.get(r.mealId) ?? [];
    list.push({
      id: r.id,
      foodId: r.foodId,
      foodName: r.foodName,
      safetyFlag: r.safetyFlag ?? "safe",
      safetyNote: r.safetyNote ?? null,
      nutrientTags: r.nutrientTags ?? [],
      category: r.category ?? null,
    });
    itemsByMeal.set(r.mealId, list);
  }

  const order = ["breakfast", "lunch", "dinner", "snack"];
  for (const m of mealRows) {
    const list = map.get(m.dayRecordId) ?? [];
    list.push({ id: m.id, mealType: m.mealType, items: itemsByMeal.get(m.id) ?? [] });
    map.set(m.dayRecordId, list);
  }
  for (const [k, v] of map) {
    map.set(k, v.sort((a, b) => order.indexOf(a.mealType) - order.indexOf(b.mealType)));
  }
  return map;
}

export async function getDayData(pregnancyId: number, date: string) {
  const db = getDb();
  const [record] = await db
    .select()
    .from(t.dayRecords)
    .where(and(eq(t.dayRecords.pregnancyId, pregnancyId), eq(t.dayRecords.date, date)))
    .limit(1);
  const checkups = await db
    .select()
    .from(t.checkups)
    .where(and(eq(t.checkups.pregnancyId, pregnancyId), eq(t.checkups.date, date)))
    .orderBy(asc(t.checkups.id));
  let meals: MealView[] = [];
  if (record) {
    const map = await fetchMealsForRecords([record.id]);
    meals = map.get(record.id) ?? [];
  }
  return { record: record ?? null, meals, checkups };
}

export async function fetchDayBundles(
  pregnancyId: number,
  start: string,
  end: string
): Promise<DayBundle[]> {
  const db = getDb();
  const records = await db
    .select()
    .from(t.dayRecords)
    .where(
      and(
        eq(t.dayRecords.pregnancyId, pregnancyId),
        gte(t.dayRecords.date, start),
        lte(t.dayRecords.date, end)
      )
    )
    .orderBy(asc(t.dayRecords.date));
  const mealsMap = await fetchMealsForRecords(records.map((r) => r.id));
  const byDate = new Map(records.map((r) => [r.date, r]));
  return eachDay(start, end).map((date) => {
    const record = byDate.get(date) ?? null;
    return { date, record, meals: record ? (mealsMap.get(record.id) ?? []) : [] };
  });
}

async function lastWeightBefore(pregnancyId: number, before: string) {
  const rows = await getDb()
    .select({ weightKg: t.dayRecords.weightKg, date: t.dayRecords.date })
    .from(t.dayRecords)
    .where(
      and(
        eq(t.dayRecords.pregnancyId, pregnancyId),
        lt(t.dayRecords.date, before),
        isNotNull(t.dayRecords.weightKg)
      )
    )
    .orderBy(desc(t.dayRecords.date))
    .limit(1);
  const r = rows[0];
  return r && r.weightKg != null ? { weightKg: r.weightKg, date: r.date } : null;
}

async function lastWeightUpTo(pregnancyId: number, upTo: string) {
  const rows = await getDb()
    .select({ weightKg: t.dayRecords.weightKg, date: t.dayRecords.date })
    .from(t.dayRecords)
    .where(
      and(
        eq(t.dayRecords.pregnancyId, pregnancyId),
        lte(t.dayRecords.date, upTo),
        isNotNull(t.dayRecords.weightKg)
      )
    )
    .orderBy(desc(t.dayRecords.date))
    .limit(1);
  const r = rows[0];
  return r && r.weightKg != null ? { weightKg: r.weightKg, date: r.date } : null;
}

export async function getStatusMap(pregnancyId: number): Promise<Map<number, t.CheckupStatus>> {
  const rows = await getDb()
    .select()
    .from(t.checkupStatuses)
    .where(eq(t.checkupStatuses.pregnancyId, pregnancyId));
  return new Map(rows.map((r) => [r.scheduleId, r]));
}

export async function getScheduleForWeeks(wStart: number, wEnd: number) {
  return getDb()
    .select()
    .from(t.checkupSchedule)
    .where(
      and(lte(t.checkupSchedule.weekStart, wEnd), gte(t.checkupSchedule.weekEnd, wStart))
    )
    .orderBy(asc(t.checkupSchedule.sortOrder));
}

function withStatus(
  items: CheckupScheduleItem[],
  statuses: Map<number, t.CheckupStatus>
): ScheduleWithStatus[] {
  return items.map((s) => {
    const st = statuses.get(s.id);
    return { ...s, status: st?.status ?? "pending", scheduledDate: st?.scheduledDate ?? null };
  });
}

export async function getAllScheduleWithStatus(pregnancyId: number): Promise<ScheduleWithStatus[]> {
  const db = getDb();
  const [all, statuses] = await Promise.all([
    db.select().from(t.checkupSchedule).orderBy(asc(t.checkupSchedule.sortOrder)),
    getStatusMap(pregnancyId),
  ]);
  return withStatus(all, statuses);
}

export async function getAllCheckups(pregnancyId: number): Promise<Checkup[]> {
  return getDb()
    .select()
    .from(t.checkups)
    .where(eq(t.checkups.pregnancyId, pregnancyId))
    .orderBy(desc(t.checkups.date), desc(t.checkups.id));
}

async function getCheckupsInRange(pregnancyId: number, start: string, end: string) {
  return getDb()
    .select()
    .from(t.checkups)
    .where(
      and(
        eq(t.checkups.pregnancyId, pregnancyId),
        gte(t.checkups.date, start),
        lte(t.checkups.date, end)
      )
    )
    .orderBy(asc(t.checkups.date), asc(t.checkups.id));
}

async function getSummaryText(pregnancyId: number, type: "week" | "month", num: number) {
  const [row] = await getDb()
    .select()
    .from(t.periodSummaries)
    .where(
      and(
        eq(t.periodSummaries.pregnancyId, pregnancyId),
        eq(t.periodSummaries.periodType, type),
        eq(t.periodSummaries.periodNumber, num)
      )
    )
    .limit(1);
  return row?.summaryText ?? "";
}

/* ---------------------------- 统计计算 ---------------------------- */

function avg(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

export function computeStats(bundles: DayBundle[]): PeriodStats {
  const recs = bundles.map((b) => b.record).filter((r): r is DayRecord => r !== null);

  const weightEntries = recs.filter((r) => r.weightKg != null);
  const wFirst = weightEntries.length ? weightEntries[0].weightKg! : null;
  const wLast = weightEntries.length ? weightEntries[weightEntries.length - 1].weightKg! : null;
  const wLastDate = weightEntries.length ? weightEntries[weightEntries.length - 1].date : null;

  const bpEntries = recs.filter((r) => r.bpSystolic != null && r.bpDiastolic != null);
  const sysList = bpEntries.map((r) => r.bpSystolic!);
  const diaList = bpEntries.map((r) => r.bpDiastolic!);
  const bpAvgSys = avg(sysList);
  const bpAvgDia = avg(diaList);

  const fastList = recs.filter((r) => r.glucoseFasting != null).map((r) => r.glucoseFasting!);
  const postList = recs
    .filter((r) => r.glucosePostprandial != null)
    .map((r) => r.glucosePostprandial!);

  const fetalRecs = recs.filter((r) => r.fetalMovementCount != null);
  const fetalTotal = fetalRecs.reduce((a, r) => a + (r.fetalMovementCount ?? 0), 0);
  const fetalMinutes = recs.reduce((a, r) => a + (r.fetalMovementMinutes ?? 0), 0);

  const sleepList = recs.filter((r) => r.sleepHours != null).map((r) => r.sleepHours!);
  const qualityList = recs.filter((r) => r.sleepQuality != null).map((r) => r.sleepQuality!);
  const moodList = recs.filter((r) => r.mood != null).map((r) => r.mood!);

  const nauseaRecs = recs.filter((r) => (r.nausea ?? 0) > 0);
  const fatigueRecs = recs.filter((r) => (r.fatigue ?? 0) > 0);
  const edemaRecs = recs.filter((r) => (r.edema ?? 0) > 0);

  // 菜单与营养
  const foodMap = new Map<string, { flag: string; note: string | null }>();
  const nutrientDays: Record<string, number> = Object.fromEntries(NUTRIENTS.map((n) => [n.key, 0]));
  let mealDays = 0;
  for (const b of bundles) {
    const dayItems = b.meals.flatMap((m) => m.items);
    if (dayItems.length === 0) continue;
    mealDays++;
    const dayTags = new Set<string>();
    for (const it of dayItems) {
      if (!foodMap.has(it.foodName)) {
        foodMap.set(it.foodName, { flag: it.safetyFlag, note: it.safetyNote });
      }
      for (const tag of it.nutrientTags) dayTags.add(tag);
    }
    for (const tag of dayTags) {
      if (tag in nutrientDays) nutrientDays[tag]++;
    }
  }
  const safetyIssues: PeriodStats["foods"]["safetyIssues"] = [];
  for (const [name, info] of foodMap) {
    if (info.flag === "caution" || info.flag === "avoid") {
      safetyIssues.push({ name, flag: info.flag, note: info.note });
    }
  }

  return {
    recordedDays: recs.length,
    weight: {
      first: wFirst,
      last: wLast,
      change: wFirst != null && wLast != null ? round1(wLast - wFirst) : null,
      count: weightEntries.length,
      lastDate: wLastDate,
    },
    bp: {
      avgSys: bpAvgSys != null ? round1(bpAvgSys) : null,
      avgDia: bpAvgDia != null ? round1(bpAvgDia) : null,
      maxSys: sysList.length ? Math.max(...sysList) : null,
      maxDia: diaList.length ? Math.max(...diaList) : null,
      count: bpEntries.length,
      highCount: bpEntries.filter(
        (r) => r.bpSystolic! >= BP_WARN_SYSTOLIC || r.bpDiastolic! >= BP_WARN_DIASTOLIC
      ).length,
    },
    glucose: {
      avgFasting: fastList.length ? round1(avg(fastList)!) : null,
      avgPost: postList.length ? round1(avg(postList)!) : null,
      fastCount: fastList.length,
      postCount: postList.length,
    },
    fetal: {
      totalCount: fetalTotal,
      daysCounted: fetalRecs.length,
      avgPerDay: fetalRecs.length ? round1(fetalTotal / fetalRecs.length) : null,
      totalMinutes: fetalMinutes,
    },
    sleep: {
      avgHours: sleepList.length ? round1(avg(sleepList)!) : null,
      count: sleepList.length,
      avgQuality: qualityList.length ? round1(avg(qualityList)!) : null,
    },
    mood: { avg: moodList.length ? round1(avg(moodList)!) : null, count: moodList.length },
    symptoms: {
      nauseaDays: nauseaRecs.length,
      nauseaMax: nauseaRecs.length ? Math.max(...nauseaRecs.map((r) => r.nausea!)) : 0,
      fatigueDays: fatigueRecs.length,
      fatigueMax: fatigueRecs.length ? Math.max(...fatigueRecs.map((r) => r.fatigue!)) : 0,
      edemaDays: edemaRecs.length,
      edemaMax: edemaRecs.length ? Math.max(...edemaRecs.map((r) => r.edema!)) : 0,
    },
    foods: {
      distinct: [...foodMap.keys()].sort((a, b) => a.localeCompare(b, "zh-CN")),
      safetyIssues,
      mealDays,
    },
    nutrientDays,
    notesDays: recs.filter((r) => (r.notes ?? "").trim() !== "").length,
  };
}

/* ---------------------------- 周 / 月 / 首页 / 趋势 ---------------------------- */

async function computeWeightEvalUpTo(
  pregnancy: Pregnancy,
  upTo: string
): Promise<WeightEval | null> {
  if (!pregnancy.heightCm || !pregnancy.prePregnancyWeightKg) return null;
  const last = await lastWeightUpTo(pregnancy.id, upTo);
  if (!last) return null;
  const bmi = bmiOf(pregnancy.prePregnancyWeightKg, pregnancy.heightCm);
  if (bmi == null) return null;
  const category = categoryOfBmi(bmi);
  const week = Math.min(40, Math.max(0, weekOfDate(pregnancy.lmpDate, last.date)));
  const band = weightGainBand(category, week);
  const gain = round1(last.weightKg - pregnancy.prePregnancyWeightKg);
  const status: WeightEval["status"] = gain < band.low ? "low" : gain > band.high ? "high" : "ok";
  return { bmi, category, weightKg: last.weightKg, date: last.date, week, gain, band, status };
}

export async function getWeekData(pregnancy: Pregnancy, week: number): Promise<WeekData> {
  const lmp = pregnancy.lmpDate;
  const range = weekRange(lmp, week);
  const bundles = await fetchDayBundles(pregnancy.id, range.start, range.end);
  const stats = computeStats(bundles);
  const [prevWeight, scheduleRaw, statuses, checkups, summary] = await Promise.all([
    lastWeightBefore(pregnancy.id, range.start),
    getScheduleForWeeks(week, week),
    getStatusMap(pregnancy.id),
    getCheckupsInRange(pregnancy.id, range.start, range.end),
    getSummaryText(pregnancy.id, "week", week),
  ]);
  return {
    week,
    range,
    month: monthOfWeek(week),
    bundles,
    stats,
    prevWeight,
    schedule: withStatus(scheduleRaw, statuses),
    checkups,
    summary,
  };
}

export async function getMonthData(pregnancy: Pregnancy, month: number): Promise<MonthData> {
  const lmp = pregnancy.lmpDate;
  const mr = monthRange(lmp, month);
  const bundles = await fetchDayBundles(pregnancy.id, mr.start, mr.end);
  const stats = computeStats(bundles);
  const weekNums = weeksOfMonth(month);

  const [scheduleRaw, nextScheduleRaw, statuses, checkups, summaryRows, monthSummary, weightEval] =
    await Promise.all([
      getScheduleForWeeks(mr.weekStart, mr.weekEnd),
      month < 10 ? getScheduleForWeeks((month) * 4, month * 4 + 3) : Promise.resolve([]),
      getStatusMap(pregnancy.id),
      getCheckupsInRange(pregnancy.id, mr.start, mr.end),
      getDb()
        .select()
        .from(t.periodSummaries)
        .where(
          and(
            eq(t.periodSummaries.pregnancyId, pregnancy.id),
            eq(t.periodSummaries.periodType, "week"),
            inArray(t.periodSummaries.periodNumber, weekNums)
          )
        ),
      getSummaryText(pregnancy.id, "month", month),
      computeWeightEvalUpTo(pregnancy, mr.end),
    ]);

  const weekSummaryMap = new Map(summaryRows.map((r) => [r.periodNumber, r.summaryText]));
  const weeks: WeekBrief[] = weekNums.map((w) => {
    const wr = weekRange(lmp, w);
    const wb = bundles.filter((b) => b.date >= wr.start && b.date <= wr.end);
    return { week: w, range: wr, stats: computeStats(wb), summaryText: weekSummaryMap.get(w) ?? "" };
  });

  return {
    month,
    range: mr,
    stats,
    weeks,
    schedule: withStatus(scheduleRaw, statuses),
    nextSchedule: withStatus(nextScheduleRaw, statuses).filter(
      (s) => s.status !== "done" && s.status !== "skipped"
    ),
    checkups,
    summary: monthSummary,
    weightEval,
    hasWeightProfile: !!(pregnancy.heightCm && pregnancy.prePregnancyWeightKg),
  };
}

export async function getDashboardData(pregnancy: Pregnancy, today: string): Promise<DashboardData> {
  const lmp = pregnancy.lmpDate;
  const age = gestAgeAt(lmp, today);
  const edd = calcEdd(lmp);
  const daysLeft = -age.days + 280;
  const week = Math.min(MAX_WEEK, Math.max(0, age.week));
  const month = monthOfWeek(week);
  const trimester = trimesterOfMonth(month);

  if (age.days < 0) {
    return {
      today,
      age,
      edd,
      daysLeft,
      week,
      month,
      trimester,
      weekData: null,
      monthData: null,
      upcoming: [],
      todayRecorded: false,
    };
  }

  const [weekData, monthData, upcomingRaw, statuses] = await Promise.all([
    getWeekData(pregnancy, week),
    getMonthData(pregnancy, month),
    getScheduleForWeeks(week, MAX_WEEK),
    getStatusMap(pregnancy.id),
  ]);

  const upcoming = withStatus(upcomingRaw, statuses)
    .filter((s) => s.status !== "done" && s.status !== "skipped")
    .slice(0, 3);
  const todayRecorded = weekData.bundles.some(
    (b) => b.date === today && (b.record !== null || b.meals.length > 0)
  );

  return {
    today,
    age,
    edd,
    daysLeft,
    week,
    month,
    trimester,
    weekData,
    monthData,
    upcoming,
    todayRecorded,
  };
}

export async function getTrendsData(pregnancy: Pregnancy): Promise<TrendsData> {
  const db = getDb();
  const rows = await db
    .select()
    .from(t.dayRecords)
    .where(eq(t.dayRecords.pregnancyId, pregnancy.id))
    .orderBy(asc(t.dayRecords.date));

  let profile: TrendsData["profile"] = null;
  let cat: WeightCategory | null = null;
  if (pregnancy.heightCm && pregnancy.prePregnancyWeightKg) {
    const bmi = bmiOf(pregnancy.prePregnancyWeightKg, pregnancy.heightCm);
    if (bmi != null) {
      cat = categoryOfBmi(bmi);
      profile = {
        bmi,
        categoryLabel: cat.label,
        preWeightKg: pregnancy.prePregnancyWeightKg,
      };
    }
  }

  const weightPoints: TrendsData["weightPoints"] = [];
  const bpPoints: TrendsData["bpPoints"] = [];
  const glucosePoints: TrendsData["glucosePoints"] = [];
  const fetalPoints: TrendsData["fetalPoints"] = [];
  const hcgPoints: TrendsData["hcgPoints"] = [];
  const progesteronePoints: TrendsData["progesteronePoints"] = [];

  for (const r of rows) {
    if (r.weightKg != null) {
      let low: number | null = null;
      let high: number | null = null;
      if (cat && pregnancy.prePregnancyWeightKg) {
        const w = Math.min(40, Math.max(0, weekOfDate(pregnancy.lmpDate, r.date)));
        const band = weightGainBand(cat, w);
        low = round1(pregnancy.prePregnancyWeightKg + band.low);
        high = round1(pregnancy.prePregnancyWeightKg + band.high);
      }
      weightPoints.push({ date: r.date, weight: r.weightKg, low, high });
    }
    if (r.bpSystolic != null && r.bpDiastolic != null) {
      bpPoints.push({ date: r.date, sys: r.bpSystolic, dia: r.bpDiastolic });
    }
    if (r.glucoseFasting != null || r.glucosePostprandial != null) {
      glucosePoints.push({
        date: r.date,
        fasting: r.glucoseFasting ?? null,
        post: r.glucosePostprandial ?? null,
      });
    }
    if (r.fetalMovementCount != null) {
      fetalPoints.push({ date: r.date, count: r.fetalMovementCount });
    }
    if (r.hcgMiuMl != null) {
      hcgPoints.push({ date: r.date, value: r.hcgMiuMl });
    }
    if (r.progesteroneNgMl != null) {
      progesteronePoints.push({ date: r.date, value: r.progesteroneNgMl });
    }
  }

  return { weightPoints, bpPoints, glucosePoints, fetalPoints, hcgPoints, progesteronePoints, profile };
}

/* ---------------------------- 导出 ---------------------------- */

export async function exportPregnancy(pregnancy: Pregnancy) {
  const db = getDb();
  const records = await db
    .select()
    .from(t.dayRecords)
    .where(eq(t.dayRecords.pregnancyId, pregnancy.id))
    .orderBy(asc(t.dayRecords.date));
  const mealsMap = await fetchMealsForRecords(records.map((r) => r.id));
  const [checkups, statusRows, summaries] = await Promise.all([
    db
      .select()
      .from(t.checkups)
      .where(eq(t.checkups.pregnancyId, pregnancy.id))
      .orderBy(asc(t.checkups.date)),
    db
      .select({
        scheduleId: t.checkupStatuses.scheduleId,
        name: t.checkupSchedule.name,
        weekStart: t.checkupSchedule.weekStart,
        weekEnd: t.checkupSchedule.weekEnd,
        status: t.checkupStatuses.status,
        scheduledDate: t.checkupStatuses.scheduledDate,
      })
      .from(t.checkupStatuses)
      .innerJoin(t.checkupSchedule, eq(t.checkupStatuses.scheduleId, t.checkupSchedule.id))
      .where(eq(t.checkupStatuses.pregnancyId, pregnancy.id)),
    db
      .select()
      .from(t.periodSummaries)
      .where(eq(t.periodSummaries.pregnancyId, pregnancy.id))
      .orderBy(asc(t.periodSummaries.periodType), asc(t.periodSummaries.periodNumber)),
  ]);

  return {
    pregnancy: {
      nickname: pregnancy.nickname,
      lmpDate: pregnancy.lmpDate,
      edd: calcEdd(pregnancy.lmpDate),
      heightCm: pregnancy.heightCm,
      prePregnancyWeightKg: pregnancy.prePregnancyWeightKg,
    },
    days: records.map((r) => ({
      date: r.date,
      weightKg: r.weightKg,
      bpSystolic: r.bpSystolic,
      bpDiastolic: r.bpDiastolic,
      glucoseFasting: r.glucoseFasting,
      glucosePostprandial: r.glucosePostprandial,
      hcgMiuMl: r.hcgMiuMl,
      progesteroneNgMl: r.progesteroneNgMl,
      fetalMovementCount: r.fetalMovementCount,
      fetalMovementMinutes: r.fetalMovementMinutes,
      mood: r.mood,
      sleepHours: r.sleepHours,
      sleepQuality: r.sleepQuality,
      nausea: r.nausea,
      fatigue: r.fatigue,
      edema: r.edema,
      notes: r.notes,
      meals: Object.fromEntries(
        (mealsMap.get(r.id) ?? []).map((m) => [
          m.mealType,
          m.items.map((i) => ({
            name: i.foodName,
            safetyFlag: i.safetyFlag,
            nutrientTags: i.nutrientTags,
          })),
        ])
      ),
    })),
    checkups: checkups.map((c) => ({
      date: c.date,
      title: c.title,
      results: c.results,
      doctorNotes: c.doctorNotes,
    })),
    checkupStatuses: statusRows,
    summaries: summaries.map((s) => ({
      periodType: s.periodType,
      periodNumber: s.periodNumber,
      summaryText: s.summaryText,
      updatedAt: s.updatedAt,
    })),
  };
}

/* ---------------------------- 常规模块：指标与用药 ---------------------------- */

export function hasGeneralContent(r: GeneralRecord): boolean {
  return (
    r.weightKg != null ||
    r.bpSystolic != null ||
    r.bpDiastolic != null ||
    r.glucoseFasting != null ||
    r.glucosePostprandial != null ||
    r.heartRate != null ||
    r.temperatureC != null ||
    r.spo2 != null ||
    r.sleepHours != null ||
    r.sleepQuality != null ||
    (r.notes ?? "").trim() !== ""
  );
}

export async function getGeneralDayData(memberId: number, date: string) {
  const db = getDb();
  const [record] = await db
    .select()
    .from(t.generalRecords)
    .where(and(eq(t.generalRecords.memberId, memberId), eq(t.generalRecords.date, date)))
    .limit(1);
  const meds = await db
    .select()
    .from(t.medications)
    .where(and(eq(t.medications.memberId, memberId), eq(t.medications.date, date)))
    .orderBy(asc(t.medications.time), asc(t.medications.id));
  return { record: record ?? null, medications: meds as Medication[] };
}

export interface GeneralTrendsData {
  weightPoints: { date: string; value: number }[];
  bpPoints: { date: string; sys: number; dia: number }[];
  glucosePoints: { date: string; fasting: number | null; post: number | null }[];
  heartRatePoints: { date: string; value: number }[];
  temperaturePoints: { date: string; value: number }[];
  spo2Points: { date: string; value: number }[];
  sleepPoints: { date: string; hours: number | null; quality: number | null }[];
}

export async function getGeneralTrendsData(memberId: number): Promise<GeneralTrendsData> {
  const rows = await getDb()
    .select()
    .from(t.generalRecords)
    .where(eq(t.generalRecords.memberId, memberId))
    .orderBy(asc(t.generalRecords.date));
  const out: GeneralTrendsData = {
    weightPoints: [],
    bpPoints: [],
    glucosePoints: [],
    heartRatePoints: [],
    temperaturePoints: [],
    spo2Points: [],
    sleepPoints: [],
  };
  for (const r of rows) {
    if (r.weightKg != null) out.weightPoints.push({ date: r.date, value: r.weightKg });
    if (r.bpSystolic != null && r.bpDiastolic != null) {
      out.bpPoints.push({ date: r.date, sys: r.bpSystolic, dia: r.bpDiastolic });
    }
    if (r.glucoseFasting != null || r.glucosePostprandial != null) {
      out.glucosePoints.push({
        date: r.date,
        fasting: r.glucoseFasting ?? null,
        post: r.glucosePostprandial ?? null,
      });
    }
    if (r.heartRate != null) out.heartRatePoints.push({ date: r.date, value: r.heartRate });
    if (r.temperatureC != null) out.temperaturePoints.push({ date: r.date, value: r.temperatureC });
    if (r.spo2 != null) out.spo2Points.push({ date: r.date, value: r.spo2 });
    if (r.sleepHours != null || r.sleepQuality != null) {
      out.sleepPoints.push({
        date: r.date,
        hours: r.sleepHours ?? null,
        quality: r.sleepQuality ?? null,
      });
    }
  }
  return out;
}

export interface GeneralHomeData {
  todayRecord: GeneralRecord | null;
  todayMeds: Medication[];
  recordedDays7: number;
  lastWeight: { date: string; value: number } | null;
  lastBp: { date: string; sys: number; dia: number } | null;
  totalRecords: number;
  totalMeds: number;
}

export async function getGeneralHomeData(
  memberId: number,
  today: string,
  metrics: readonly GeneralMetricKey[]
): Promise<GeneralHomeData> {
  const db = getDb();
  const weekStart = addDays(today, -6);
  const enabled = new Set<GeneralMetricKey>(metrics);
  const hasMetricsGroup = metrics.some((k) => k !== "medications");
  const [recordRows, meds, medsToday] = await Promise.all([
    db
      .select()
      .from(t.generalRecords)
      .where(eq(t.generalRecords.memberId, memberId))
      .orderBy(asc(t.generalRecords.date)),
    db
      .select({ id: t.medications.id })
      .from(t.medications)
      .where(eq(t.medications.memberId, memberId)),
    db
      .select()
      .from(t.medications)
      .where(and(eq(t.medications.memberId, memberId), eq(t.medications.date, today)))
      .orderBy(asc(t.medications.time), asc(t.medications.id)),
  ]);
  const contentRows = hasMetricsGroup
    ? recordRows.filter((r) => hasEnabledGeneralContent(r, metrics))
    : [];
  const todayRecord = contentRows.find((r) => r.date === today) ?? null;
  let lastWeight: GeneralHomeData["lastWeight"] = null;
  let lastBp: GeneralHomeData["lastBp"] = null;
  for (const r of contentRows) {
    if (enabled.has("weight") && r.weightKg != null) {
      lastWeight = { date: r.date, value: r.weightKg };
    }
    if (enabled.has("bp") && r.bpSystolic != null && r.bpDiastolic != null) {
      lastBp = { date: r.date, sys: r.bpSystolic, dia: r.bpDiastolic };
    }
  }
  const medsEnabled = enabled.has("medications");
  return {
    todayRecord,
    todayMeds: medsEnabled ? (medsToday as Medication[]) : [],
    recordedDays7: contentRows.filter((r) => r.date >= weekStart && r.date <= today).length,
    lastWeight,
    lastBp,
    totalRecords: contentRows.length,
    totalMeds: medsEnabled ? meds.length : 0,
  };
}

/* ---------------------------- 家庭总览与授权视图 ---------------------------- */

export interface FamilyMemberView {
  id: number;
  userId: number;
  name: string;
  relation: string;
  generation: number;
  module: string;
  role: string;
  gender: string | null;
  birthDate: string | null;
  /** 农历生日（未存时读取回退为按阳历换算的值） */
  lunarBirthMonth: number | null;
  lunarBirthDay: number | null;
  lunarBirthIsLeap: boolean;
  avatarVersion: number | null;
  idcardMasked: string | null;
  phoneMasked: string | null;
  emailMasked: string | null;
  fatherMemberId: number | null;
  motherMemberId: number | null;
  spouseMemberId: number | null;
  /** 常规成员已启用的记录项目 key；空数组表示未设置 */
  enabledMetrics: GeneralMetricKey[];
  /** 可查看该成员全部已启用记录的成员 userId 列表（含代记人，可写自动包含可见） */
  viewers: number[];
  /** 权限项 key → 被授权代记的家庭成员 userId 列表 */
  grants: Record<string, number[]>;
}

export async function getMemberPregnancySafe(
  member: FamilyMember
): Promise<Pregnancy | null> {
  const db = getDb();
  if (member.module !== "pregnancy") return null;
  if (member.pregnancyId) {
    const [p] = await db
      .select()
      .from(t.pregnancies)
      .where(eq(t.pregnancies.id, member.pregnancyId))
      .limit(1);
    if (p) return p;
  }
  const [fallback] = await db
    .select()
    .from(t.pregnancies)
    .where(eq(t.pregnancies.userId, member.userId))
    .orderBy(asc(t.pregnancies.id))
    .limit(1);
  return fallback ?? null;
}

export async function getFamilyMembersWithGrants(): Promise<FamilyMemberView[]> {
  const db = getDb();
  const [members, grantRows, viewRows, userRows] = await Promise.all([
    db.select().from(t.familyMembers).orderBy(asc(t.familyMembers.id)),
    db.select().from(t.moduleGrants),
    db.select().from(t.memberViewGrants),
    db
      .select({
        id: t.users.id,
        idcard: t.users.idcardMasked,
        phone: t.users.phoneMasked,
        email: t.users.emailMasked,
      })
      .from(t.users),
  ]);
  const userById = new Map(userRows.map((u) => [u.id, u]));
  const grantsByTarget = new Map<number, Record<string, number[]>>();
  const viewersByTarget = new Map<number, Set<number>>();
  const addViewer = (targetId: number, userId: number) => {
    let set = viewersByTarget.get(targetId);
    if (!set) viewersByTarget.set(targetId, (set = new Set()));
    set.add(userId);
  };
  for (const g of grantRows) {
    const rec = grantsByTarget.get(g.targetMemberId) ?? {};
    (rec[g.module] ??= []).push(g.granteeUserId);
    grantsByTarget.set(g.targetMemberId, rec);
    addViewer(g.targetMemberId, g.granteeUserId);
  }
  for (const v of viewRows) addViewer(v.targetMemberId, v.granteeUserId);
  return members.map((m) => {
    const u = userById.get(m.userId);
    const lunar = effectiveLunarBirthday(m);
    return {
      id: m.id,
      userId: m.userId,
      name: m.name,
      relation: m.relation,
      generation: m.generation,
      module: m.module,
      role: m.role,
      gender: m.gender,
      birthDate: m.birthDate,
      lunarBirthMonth: lunar?.month ?? null,
      lunarBirthDay: lunar?.day ?? null,
      lunarBirthIsLeap: lunar?.isLeap ?? false,
      avatarVersion: m.avatarUpdatedAt ? m.avatarUpdatedAt.getTime() : null,
      idcardMasked: u?.idcard ?? null,
      phoneMasked: u?.phone ?? null,
      emailMasked: u?.email ?? null,
      fatherMemberId: m.fatherMemberId,
      motherMemberId: m.motherMemberId,
      spouseMemberId: m.spouseMemberId,
      enabledMetrics: getEnabledMetrics(m),
      viewers: Array.from(viewersByTarget.get(m.id) ?? []),
      grants: grantsByTarget.get(m.id) ?? {},
    };
  });
}

export interface FamilyMemberOverview {
  id: number;
  userId: number;
  name: string;
  relation: string;
  generation: number;
  module: string;
  role: string;
  gender: string | null;
  birthDate: string | null;
  lunarBirthMonth: number | null;
  lunarBirthDay: number | null;
  lunarBirthIsLeap: boolean;
  avatarVersion: number | null;
  fatherMemberId: number | null;
  motherMemberId: number | null;
  spouseMemberId: number | null;
  /** 常规成员已启用的记录项目 key；空数组表示未设置 */
  enabledMetrics: GeneralMetricKey[];
  isSelf: boolean;
  isTarget: boolean;
  /** 相对当前登录人的称谓（如 父亲 / 姐妹 / 配偶的兄弟 / 我） */
  kinLabel: string;
  /** 年龄展示（如 36 岁 / 8 个月），未填出生日期为 null */
  age: string | null;
  /** 当前登录人是否有权查看该成员的记录（本人或被授予可见/代记） */
  canView: boolean;
  todayRecorded: boolean;
  todayLine: string;
  subtitle: string;
}

export async function getFamilyOverviews(
  viewerMemberId: number,
  targetId: number,
  today: string
): Promise<FamilyMemberOverview[]> {
  const db = getDb();
  const [members, pregnancies, todayDayRecords, todayGeneral, todayMeds, viewRows, writeRows] =
    await Promise.all([
      db.select().from(t.familyMembers).orderBy(asc(t.familyMembers.id)),
      db.select().from(t.pregnancies),
      db
        .select({ pregnancyId: t.dayRecords.pregnancyId })
        .from(t.dayRecords)
        .where(eq(t.dayRecords.date, today)),
      db.select().from(t.generalRecords).where(eq(t.generalRecords.date, today)),
      db.select().from(t.medications).where(eq(t.medications.date, today)),
      db.select().from(t.memberViewGrants),
      db.select().from(t.moduleGrants),
    ]);
  const pregById = new Map(pregnancies.map((p) => [p.id, p]));
  const pregByUser = new Map<number, Pregnancy>();
  for (const p of pregnancies) if (!pregByUser.has(p.userId)) pregByUser.set(p.userId, p);
  const recordedPreg = new Set(todayDayRecords.map((r) => r.pregnancyId));
  const generalByMember = new Map(todayGeneral.map((r) => [r.memberId, r]));
  const medCountByMember = new Map<number, number>();
  for (const m of todayMeds) {
    medCountByMember.set(m.memberId, (medCountByMember.get(m.memberId) ?? 0) + 1);
  }
  const viewer = members.find((m) => m.id === viewerMemberId) ?? null;
  const owner = members.find((m) => m.role === "owner") ?? null;
  const viewerUserId = viewer?.userId ?? -1;
  const viewable = new Set<number>([viewerMemberId]);
  for (const v of viewRows) if (v.granteeUserId === viewerUserId) viewable.add(v.targetMemberId);
  for (const g of writeRows) if (g.granteeUserId === viewerUserId) viewable.add(g.targetMemberId);

  return members.map((m) => {
    const canView = viewable.has(m.id);
    let subtitle = "常规指标";
    let todayLine = "今日未记录";
    let todayRecorded = false;
    if (canView && m.module === "pregnancy") {
      const p = (m.pregnancyId ? pregById.get(m.pregnancyId) : undefined) ?? pregByUser.get(m.userId) ?? null;
      if (!p) {
        subtitle = "未建立孕期档案";
        todayLine = "尚未建立孕期档案";
      } else {
        const age = gestAgeAt(p.lmpDate, today);
        subtitle = age.label;
        todayRecorded = recordedPreg.has(p.id);
        todayLine = todayRecorded ? "今日已记录" : "今日未记录";
      }
    } else if (canView) {
      const metrics = getEnabledMetrics(m);
      if (metrics.length === 0) {
        subtitle = "未设置记录项目";
        todayLine = "未设置记录项目";
      } else {
        const hasMetricsGroup = metrics.some((k) => k !== "medications");
        const rec = generalByMember.get(m.id);
        const metricContent =
          hasMetricsGroup && rec ? hasEnabledGeneralContent(rec, metrics) : false;
        const medCount = metrics.includes("medications")
          ? (medCountByMember.get(m.id) ?? 0)
          : 0;
        todayRecorded = metricContent || medCount > 0;
        if (medCount > 0) todayLine = `今日用药 ${medCount} 次`;
        else if (todayRecorded) todayLine = "今日已记录指标";
      }
    } else {
      subtitle = "";
      todayLine = "仅本人可见";
    }
    return {
      id: m.id,
      userId: m.userId,
      name: m.name,
      relation: m.relation,
      generation: m.generation,
      module: m.module,
      role: m.role,
      gender: m.gender,
      birthDate: m.birthDate,
      lunarBirthMonth: m.lunarBirthMonth,
      lunarBirthDay: m.lunarBirthDay,
      lunarBirthIsLeap: m.lunarBirthIsLeap,
      avatarVersion: m.avatarUpdatedAt ? m.avatarUpdatedAt.getTime() : null,
      fatherMemberId: m.fatherMemberId,
      motherMemberId: m.motherMemberId,
      spouseMemberId: m.spouseMemberId,
      enabledMetrics: canView ? getEnabledMetrics(m) : [],
      isSelf: m.id === viewerMemberId,
      isTarget: m.id === targetId,
      kinLabel: viewer ? relationToViewer(viewer, m, owner?.gender) : m.relation,
      age: formatAge(m.birthDate, today),
      canView,
      todayRecorded,
      todayLine,
      subtitle,
    };
  });
}

/* ---------------------------- 全家数据导出 ---------------------------- */

export async function buildFamilyExport(
  viewerMemberId: number,
  viewerUserId: number
) {
  const db = getDb();
  const [members, userRows, viewRows, writeRows] = await Promise.all([
    db.select().from(t.familyMembers).orderBy(asc(t.familyMembers.id)),
    db
      .select({
        id: t.users.id,
        idcard: t.users.idcardMasked,
        phone: t.users.phoneMasked,
        email: t.users.emailMasked,
        displayName: t.users.displayName,
      })
      .from(t.users),
    db.select().from(t.memberViewGrants),
    db.select().from(t.moduleGrants),
  ]);
  const userMap = new Map(userRows.map((u) => [u.id, u]));
  const visible = new Set<number>([viewerMemberId]);
  for (const v of viewRows) if (v.granteeUserId === viewerUserId) visible.add(v.targetMemberId);
  for (const g of writeRows) if (g.granteeUserId === viewerUserId) visible.add(g.targetMemberId);
  const out: Record<string, unknown>[] = [];
  for (const m of members) {
    if (!visible.has(m.id)) continue;
    const u = userMap.get(m.userId);
    const base = {
      id: m.id,
      name: m.name,
      relation: m.relation,
      generation: m.generation,
      module: m.module,
      role: m.role,
      gender: m.gender,
      birthDate: m.birthDate,
      fatherMemberId: m.fatherMemberId,
      motherMemberId: m.motherMemberId,
      spouseMemberId: m.spouseMemberId,
      enabledMetrics: getEnabledMetrics(m),
      account: {
        idcardMasked: u?.idcard ?? "",
        phoneMasked: u?.phone ?? null,
        emailMasked: u?.email ?? null,
        displayName: u?.displayName ?? "",
      },
    };
    if (m.module === "pregnancy") {
      const p = await getMemberPregnancySafe(m);
      if (p) {
        out.push({ ...base, ...(await exportPregnancy(p)) });
      } else {
        out.push({ ...base, pregnancy: null, days: [], checkups: [], checkupStatuses: [], summaries: [] });
      }
    } else {
      const [records, meds] = await Promise.all([
        db
          .select()
          .from(t.generalRecords)
          .where(eq(t.generalRecords.memberId, m.id))
          .orderBy(asc(t.generalRecords.date)),
        db
          .select()
          .from(t.medications)
          .where(eq(t.medications.memberId, m.id))
          .orderBy(asc(t.medications.date), asc(t.medications.id)),
      ]);
      out.push({
        ...base,
        general: {
          records: records.map((r) => ({
            date: r.date,
            weightKg: r.weightKg,
            bpSystolic: r.bpSystolic,
            bpDiastolic: r.bpDiastolic,
            glucoseFasting: r.glucoseFasting,
            glucosePostprandial: r.glucosePostprandial,
            heartRate: r.heartRate,
            temperatureC: r.temperatureC,
            spo2: r.spo2,
            sleepHours: r.sleepHours,
            sleepQuality: r.sleepQuality,
            notes: r.notes,
          })),
          medications: meds.map((x) => ({
            date: x.date,
            name: x.name,
            dose: x.dose,
            time: x.time,
            note: x.note,
          })),
        },
      });
    }
  }
  return { exportedAt: new Date().toISOString(), members: out };
}
