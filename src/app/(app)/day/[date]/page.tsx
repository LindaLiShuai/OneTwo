import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DaySkeleton } from "@/components/skeletons";
import { Badge } from "@/components/ui/badge";
import { CheckupSection } from "@/components/checkup-section";
import { DayMetricsForm, type DayMetricsStrings } from "@/components/day-metrics-form";
import { GeneralMetricsForm, type GeneralMetricsStrings } from "@/components/general-metrics-form";
import { MealsEditor } from "@/components/meals-editor";
import { MedicationsEditor } from "@/components/medications-editor";
import { NoteEditor } from "@/components/note-editor";
import { getDayData, getFoods, getGeneralDayData, getMemberPregnancySafe } from "@/lib/agg";
import { addDays, fmtFullCn, isValidDateStr, todayStr, weekdayCn } from "@/lib/dates";
import { gestAgeAt, monthOfDate } from "@/lib/gestation";
import { getEnabledMetrics } from "@/lib/metrics";
import { canWrite, requireView, type ViewContext } from "@/lib/session";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ date: string }>;
}): Promise<Metadata> {
  const { date } = await params;
  return { title: isValidDateStr(date) ? `每日记录 · ${date}` : "每日记录" };
}

const navLinkClass =
  "inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

export default function DayPage({ params }: { params: Promise<{ date: string }> }) {
  return (
    <Suspense fallback={<DaySkeleton />}>
      <DayContent params={params} />
    </Suspense>
  );
}

async function DayContent({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  if (!isValidDateStr(date)) notFound();

  const ctx = await requireView();
  const today = todayStr();
  const target = ctx.target;

  if (target.module === "general") {
    return <GeneralDay ctx={ctx} date={date} today={today} />;
  }

  const pregnancy = await getMemberPregnancySafe(target);
  if (!pregnancy) {
    return (
      <div className="space-y-4">
        <DateHeader date={date} today={today} />
        <Card>
          <CardContent className="p-5 text-sm text-muted-foreground">
            成员「{target.name}」使用孕期手记，但尚未建立孕期档案，无法记录。请前往
            <Link
              href={`/member/${target.id}`}
              className="mx-1 text-primary underline-offset-2 hover:underline"
            >
              成员主页
            </Link>
            的「记录与权限」填写末次月经日期创建档案。
          </CardContent>
        </Card>
      </div>
    );
  }

  const lmp = pregnancy.lmpDate;
  const age = gestAgeAt(lmp, date);
  const week = Math.max(0, age.week);
  const month = monthOfDate(lmp, date);

  const [
    { record, meals, checkups },
    foods,
    canMetrics,
    canNotes,
    canMeals,
    canCheckups,
  ] = await Promise.all([
    getDayData(pregnancy.id, date),
    getFoods(),
    canWrite(ctx, target, "day_metrics"),
    canWrite(ctx, target, "day_notes"),
    canWrite(ctx, target, "meals"),
    canWrite(ctx, target, "checkups_record"),
  ]);

  const initial: DayMetricsStrings = {
    weightKg: record?.weightKg?.toString() ?? "",
    bpSystolic: record?.bpSystolic?.toString() ?? "",
    bpDiastolic: record?.bpDiastolic?.toString() ?? "",
    glucoseFasting: record?.glucoseFasting?.toString() ?? "",
    glucosePostprandial: record?.glucosePostprandial?.toString() ?? "",
    hcgMiuMl: record?.hcgMiuMl?.toString() ?? "",
    progesteroneNgMl: record?.progesteroneNgMl?.toString() ?? "",
    fetalMovementCount: record?.fetalMovementCount?.toString() ?? "",
    fetalMovementMinutes: record?.fetalMovementMinutes?.toString() ?? "",
    mood: record?.mood?.toString() ?? "",
    sleepHours: record?.sleepHours?.toString() ?? "",
    sleepQuality: record?.sleepQuality?.toString() ?? "",
    nausea: record?.nausea?.toString() ?? "",
    fatigue: record?.fatigue?.toString() ?? "",
    edema: record?.edema?.toString() ?? "",
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link href={`/day/${addDays(date, -1)}`} className={navLinkClass}>
          <ChevronLeft className="size-3.5" />
          前一天
        </Link>
        <div className="text-center">
          <h1 className="text-xl font-semibold">
            {fmtFullCn(date)}{" "}
            <span className="font-normal text-muted-foreground">{weekdayCn(date)}</span>
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
            <Badge variant="accent">{age.label}</Badge>
            {!ctx.isSelf && <Badge variant="secondary">{target.name}</Badge>}
            {age.days >= 0 && (
              <>
                <Link href={`/week/${week}`}>
                  <Badge variant="outline" className="hover:bg-muted">
                    孕{week}周
                  </Badge>
                </Link>
                <Link href={`/month/${month}`}>
                  <Badge variant="outline" className="hover:bg-muted">
                    孕{month}月
                  </Badge>
                </Link>
              </>
            )}
            {date === today ? (
              <Badge>今天</Badge>
            ) : (
              <Link
                href={`/day/${today}`}
                className="ml-1 text-xs text-primary underline-offset-2 hover:underline"
              >
                回到今天
              </Link>
            )}
          </div>
        </div>
        <Link href={`/day/${addDays(date, 1)}`} className={navLinkClass}>
          后一天
          <ChevronRight className="size-3.5" />
        </Link>
      </div>

      {!ctx.isSelf && (
        <p className="text-center text-xs text-muted-foreground">
          正在查看 {target.name}（{target.relation}）的记录
        </p>
      )}

      {age.days < 0 && (
        <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning-foreground">
          该日期早于末次月经第一天（{lmp}），孕周显示为孕前。
        </p>
      )}

      {/* key: 切换日期时重新挂载表单，避免沿用上一天的本地状态误写到当前日期 */}
      <div key={date} className="grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <DayMetricsForm date={date} initial={initial} readOnly={!canMetrics} />
          <NoteEditor date={date} initial={record?.notes ?? ""} readOnly={!canNotes} />
        </div>
        <div className="space-y-4">
          <MealsEditor date={date} meals={meals} foods={foods} readOnly={!canMeals} />
          <CheckupSection date={date} checkups={checkups} readOnly={!canCheckups} />
        </div>
      </div>

      <p className="text-center text-xs text-muted-foreground">
        数据仅用于个人记录与回顾，不构成医疗建议。
      </p>
    </div>
  );
}

function DateHeader({ date, today }: { date: string; today: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <Link href={`/day/${addDays(date, -1)}`} className={navLinkClass}>
        <ChevronLeft className="size-3.5" />
        前一天
      </Link>
      <div className="text-center">
        <h1 className="text-xl font-semibold">
          {fmtFullCn(date)}{" "}
          <span className="font-normal text-muted-foreground">{weekdayCn(date)}</span>
        </h1>
        <div className="mt-1.5 flex items-center justify-center gap-1.5">
          {date === today ? (
            <Badge>今天</Badge>
          ) : (
            <Link
              href={`/day/${today}`}
              className="text-xs text-primary underline-offset-2 hover:underline"
            >
              回到今天
            </Link>
          )}
        </div>
      </div>
      <Link href={`/day/${addDays(date, 1)}`} className={navLinkClass}>
        后一天
        <ChevronRight className="size-3.5" />
      </Link>
    </div>
  );
}

async function GeneralDay({
  ctx,
  date,
  today,
}: {
  ctx: ViewContext;
  date: string;
  today: string;
}) {
  const target = ctx.target;
  const metrics = getEnabledMetrics(target);
  const hasMetricsGroup = metrics.some((k) => k !== "medications");
  const hasMeds = metrics.includes("medications");
  const [{ record, medications }, canMetricsRaw, canMedsRaw] = await Promise.all([
    getGeneralDayData(target.id, date),
    canWrite(ctx, target, "general_metrics"),
    canWrite(ctx, target, "medications"),
  ]);
  const canMetrics = hasMetricsGroup && canMetricsRaw;
  const canMeds = hasMeds && canMedsRaw;

  const initial: GeneralMetricsStrings = {
    weightKg: record?.weightKg?.toString() ?? "",
    bpSystolic: record?.bpSystolic?.toString() ?? "",
    bpDiastolic: record?.bpDiastolic?.toString() ?? "",
    glucoseFasting: record?.glucoseFasting?.toString() ?? "",
    glucosePostprandial: record?.glucosePostprandial?.toString() ?? "",
    heartRate: record?.heartRate?.toString() ?? "",
    temperatureC: record?.temperatureC?.toString() ?? "",
    spo2: record?.spo2?.toString() ?? "",
    sleepHours: record?.sleepHours?.toString() ?? "",
    sleepQuality: record?.sleepQuality?.toString() ?? "",
    notes: record?.notes ?? "",
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link href={`/day/${addDays(date, -1)}`} className={navLinkClass}>
          <ChevronLeft className="size-3.5" />
          前一天
        </Link>
        <div className="text-center">
          <h1 className="text-xl font-semibold">
            {fmtFullCn(date)}{" "}
            <span className="font-normal text-muted-foreground">{weekdayCn(date)}</span>
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
            <Badge variant="secondary">
              {metrics.length === 0 ? "未设置记录项目" : "常规记录"} · {target.name}
            </Badge>
            {date === today ? (
              <Badge>今天</Badge>
            ) : (
              <Link
                href={`/day/${today}`}
                className="ml-1 text-xs text-primary underline-offset-2 hover:underline"
              >
                回到今天
              </Link>
            )}
          </div>
        </div>
        <Link href={`/day/${addDays(date, 1)}`} className={navLinkClass}>
          后一天
          <ChevronRight className="size-3.5" />
        </Link>
      </div>

      {!ctx.isSelf && (
        <p className="text-center text-xs text-muted-foreground">
          正在查看 {target.name}（{target.relation}）的记录
        </p>
      )}

      {metrics.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>尚未设置记录项目</CardTitle>
            <CardDescription>{target.name} 还没有选择需要记录的项目</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>请先到成员主页的「记录与权限」中选择需要记录的项目，再回来记录。</p>
            <Link
              href={`/member/${target.id}`}
              className={buttonVariants({ variant: "default", size: "sm" })}
            >
              去成员主页设置
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div
          key={date}
          className={
            hasMetricsGroup && hasMeds
              ? "grid items-start gap-4 lg:grid-cols-2"
              : "grid items-start gap-4"
          }
        >
          {hasMetricsGroup && (
            <GeneralMetricsForm
              date={date}
              initial={initial}
              readOnly={!canMetrics}
              enabledMetrics={metrics}
            />
          )}
          {hasMeds && (
            <MedicationsEditor date={date} medications={medications} readOnly={!canMeds} />
          )}
        </div>
      )}

      <p className="text-center text-xs text-muted-foreground">
        数据仅用于个人记录与回顾，不构成医疗建议。
      </p>
    </div>
  );
}
