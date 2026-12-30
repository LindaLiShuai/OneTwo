import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { MonthSkeleton } from "@/components/skeletons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckupStatusButtons } from "@/components/checkup-status-buttons";
import { SummaryEditor } from "@/components/summary-editor";
import { getMemberPregnancySafe, getMonthData, type WeekBrief } from "@/lib/agg";
import {
  CHECKUP_STATUS_LABELS,
  MOOD_LABELS,
  NUTRIENTS,
  SAFETY_FLAG_LABELS,
  SYMPTOM_LEVELS,
} from "@/lib/constants";
import { fmtCn, fmtRange, todayStr, weekdayCn } from "@/lib/dates";
import {
  MONTHS,
  TRIMESTER_NAMES,
  monthOfDate,
  monthRange,
  trimesterOfMonth,
} from "@/lib/gestation";
import { canWrite, requireView } from "@/lib/session";
import { cn } from "@/lib/utils";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ month: string }>;
}): Promise<Metadata> {
  const { month } = await params;
  return { title: `孕${month}月` };
}

const navLinkClass =
  "inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";
const navDisabledClass =
  "inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-xs text-muted-foreground opacity-40 pointer-events-none";

function statusVariant(status: string): "success" | "warning" | "secondary" | "outline" {
  if (status === "done") return "success";
  if (status === "scheduled") return "warning";
  if (status === "skipped") return "secondary";
  return "outline";
}

function weekLabel(wStart: number, wEnd: number) {
  return wStart === wEnd ? `孕${wStart}周` : `孕${wStart}–${wEnd}周`;
}

const WEIGHT_STATUS: Record<
  "low" | "ok" | "high",
  { label: string; variant: "warning" | "success" | "destructive" }
> = {
  low: { label: "低于参考", variant: "warning" },
  ok: { label: "参考范围内", variant: "success" },
  high: { label: "高于参考", variant: "destructive" },
};

function StatCard({
  title,
  value,
  hint,
  warn,
}: {
  title: string;
  value: string;
  hint?: string;
  warn?: string;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="text-xs text-muted-foreground">{title}</div>
        <div className="mt-1 text-base font-semibold leading-snug">{value}</div>
        {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
        {warn && <div className="mt-1 text-xs text-warning-foreground">{warn}</div>}
      </CardContent>
    </Card>
  );
}

function WeekBriefCard({ w }: { w: WeekBrief }) {
  return (
    <Link
      href={`/week/${w.week}`}
      className="block rounded-lg border border-border/70 p-3 transition-colors hover:bg-muted/50"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">孕{w.week}周</span>
        <span className="text-xs text-muted-foreground">{fmtRange(w.range.start, w.range.end)}</span>
      </div>
      <div className="mt-1 text-xs text-muted-foreground">
        记录 {w.stats.recordedDays}/7 天 · 体重{" "}
        {w.stats.weight.last != null ? `${w.stats.weight.last} kg` : "—"}
        {w.stats.foods.distinct.length > 0
          ? ` · 食材 ${w.stats.foods.distinct.length} 种`
          : ""}
      </div>
      {w.summaryText ? (
        <blockquote className="mt-2 border-l-2 border-primary/50 pl-2 text-xs text-foreground/80">
          「{w.summaryText}」
        </blockquote>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground/70">未填写周总结</p>
      )}
    </Link>
  );
}

export default function MonthPage({ params }: { params: Promise<{ month: string }> }) {
  return (
    <Suspense fallback={<MonthSkeleton />}>
      <MonthContent params={params} />
    </Suspense>
  );
}

async function MonthContent({ params }: { params: Promise<{ month: string }> }) {
  const { month: monthParam } = await params;
  const month = Number(monthParam);
  if (!/^\d+$/.test(monthParam) || !Number.isInteger(month) || month < 1 || month > MONTHS) {
    notFound();
  }

  const ctx = await requireView();
  if (ctx.target.module !== "pregnancy") redirect(`/member/${ctx.target.id}`);
  const pregnancy = await getMemberPregnancySafe(ctx.target);
  if (!pregnancy) redirect(`/member/${ctx.target.id}`);
  const [d, canStatus, canSummaries] = await Promise.all([
    getMonthData(pregnancy, month),
    canWrite(ctx, ctx.target, "checkups_status"),
    canWrite(ctx, ctx.target, "summaries"),
  ]);
  const lmp = pregnancy.lmpDate;
  const today = todayStr();
  const isCurrent = monthOfDate(lmp, today) === month;
  const trimester = trimesterOfMonth(month);
  const st = d.stats;

  const nextMonth = month < MONTHS ? month + 1 : null;
  const nextRange = nextMonth ? monthRange(lmp, nextMonth) : null;

  const bpCount = st.bp.count;
  const glucoseCount = st.glucose.fastCount + st.glucose.postCount;
  const symptomDays = st.symptoms.nauseaDays + st.symptoms.fatigueDays + st.symptoms.edemaDays;
  const sortedNutrientDays = NUTRIENTS.map((n) => ({
    label: n.label,
    days: st.nutrientDays[n.key] ?? 0,
  }));
  const coveredNutrients = sortedNutrientDays.filter((n) => n.days > 0);

  return (
    <div className="space-y-4">
      {/* 头部导航 */}
      <div className="flex items-center justify-between gap-2">
        {month > 1 ? (
          <Link href={`/month/${month - 1}`} className={navLinkClass}>
            <ChevronLeft className="size-3.5" />
            上一月
          </Link>
        ) : (
          <span className={navDisabledClass}>
            <ChevronLeft className="size-3.5" />
            上一月
          </span>
        )}
        <div className="text-center">
          <h1 className="text-xl font-semibold">孕{month}月</h1>
          <div className="mt-1 text-sm text-muted-foreground">
            {fmtRange(d.range.start, d.range.end)}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
            <Badge variant="accent">{TRIMESTER_NAMES[trimester]}</Badge>
            <Badge variant="outline">
              涵盖孕{d.range.weekStart}–{d.range.weekEnd}周
            </Badge>
            {isCurrent && <Badge>本月</Badge>}
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-1">
            {d.weeks.map((w) => (
              <Link
                key={w.week}
                href={`/week/${w.week}`}
                className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                孕{w.week}周
              </Link>
            ))}
          </div>
        </div>
        {month < MONTHS ? (
          <Link href={`/month/${month + 1}`} className={navLinkClass}>
            下一月
            <ChevronRight className="size-3.5" />
          </Link>
        ) : (
          <span className={navDisabledClass}>
            下一月
            <ChevronRight className="size-3.5" />
          </span>
        )}
      </div>

      {!ctx.isSelf && (
        <p className="text-center text-xs text-muted-foreground">
          正在查看 {ctx.target.name}（{ctx.target.relation}）的记录
        </p>
      )}

      {/* 体重与增重评估 */}
      <Card>
        <CardContent className="p-4">
          <div className="text-xs text-muted-foreground">体重与增重评估</div>
          {d.weightEval ? (
            <>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="text-lg font-semibold">{d.weightEval.weightKg} kg</span>
                <span className="text-xs text-muted-foreground">
                  最近一次：{fmtCn(d.weightEval.date)}（孕{d.weightEval.week}周）
                </span>
                <Badge variant={WEIGHT_STATUS[d.weightEval.status].variant}>
                  {WEIGHT_STATUS[d.weightEval.status].label}
                </Badge>
              </div>
              <div className="mt-1.5 text-xs text-muted-foreground">
                累计增重 {d.weightEval.gain > 0 ? "+" : ""}
                {d.weightEval.gain} kg · 孕前 BMI {d.weightEval.bmi}（{d.weightEval.category.label}）
                · 孕{d.weightEval.week}周参考增重 {d.weightEval.band.low}–{d.weightEval.band.high} kg
              </div>
            </>
          ) : (
            <div className="mt-1 text-sm text-muted-foreground">
              {d.hasWeightProfile ? (
                "本月还没有体重记录，记录体重后可查看增重评估。"
              ) : (
                <>
                  在
                  <Link
                    href="/settings"
                    className="mx-1 text-primary underline-offset-2 hover:underline"
                  >
                    设置
                  </Link>
                  中完善身高与孕前体重后，可查看个性化增重参考区间。
                </>
              )}
            </div>
          )}
          {st.weight.count > 0 && (
            <div className="mt-1 text-xs text-muted-foreground">
              本月记录 {st.weight.count} 次
              {st.weight.change != null
                ? ` · 月内变化 ${st.weight.change > 0 ? "+" : ""}${st.weight.change} kg`
                : ""}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 阶段汇总 */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard
          title="血压"
          value={st.bp.avgSys != null ? `${st.bp.avgSys}/${st.bp.avgDia} mmHg` : "—"}
          hint={bpCount > 0 ? `测量 ${bpCount} 次 · 最高 ${st.bp.maxSys}/${st.bp.maxDia}` : "本月暂无血压记录"}
          warn={
            st.bp.highCount > 0
              ? `有 ${st.bp.highCount} 次达到 140/90 警戒值，建议咨询医生`
              : undefined
          }
        />
        <StatCard
          title="血糖"
          value={
            glucoseCount > 0
              ? `空腹 ${st.glucose.avgFasting ?? "—"} / 餐后 ${st.glucose.avgPost ?? "—"}`
              : "—"
          }
          hint={
            glucoseCount > 0
              ? `空腹 ${st.glucose.fastCount} 次 · 餐后 ${st.glucose.postCount} 次（mmol/L）`
              : "本月暂无血糖记录"
          }
        />
        <StatCard
          title="胎动"
          value={st.fetal.daysCounted > 0 ? `共 ${st.fetal.totalCount} 次` : "—"}
          hint={
            st.fetal.daysCounted > 0
              ? `记录 ${st.fetal.daysCounted} 天 · 日均 ${st.fetal.avgPerDay} 次`
              : "本月暂无胎动记录"
          }
        />
        <StatCard
          title="睡眠与心情"
          value={st.sleep.avgHours != null ? `睡眠 ${st.sleep.avgHours} 小时` : "—"}
          hint={
            [
              st.mood.avg != null
                ? `心情 ${st.mood.avg}（${MOOD_LABELS[Math.round(st.mood.avg)]}）`
                : null,
              st.sleep.avgQuality != null ? `睡眠质量均值 ${st.sleep.avgQuality}/3` : null,
            ]
              .filter(Boolean)
              .join(" · ") || "本月暂无睡眠/心情记录"
          }
        />
        <StatCard
          title="症状"
          value={
            symptomDays > 0
              ? `恶心 ${st.symptoms.nauseaDays} 天 · 疲劳 ${st.symptoms.fatigueDays} 天 · 水肿 ${st.symptoms.edemaDays} 天`
              : st.recordedDays > 0
                ? "无明显不适"
                : "—"
          }
          hint={
            symptomDays > 0
              ? [
                  st.symptoms.nauseaMax > 0
                    ? `孕吐最高：${SYMPTOM_LEVELS[st.symptoms.nauseaMax]}`
                    : null,
                  st.symptoms.fatigueMax > 0
                    ? `疲劳最高：${SYMPTOM_LEVELS[st.symptoms.fatigueMax]}`
                    : null,
                  st.symptoms.edemaMax > 0
                    ? `水肿最高：${SYMPTOM_LEVELS[st.symptoms.edemaMax]}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : undefined
          }
        />
        <StatCard
          title="菜单与营养"
          value={
            st.foods.mealDays > 0
              ? `菜单 ${st.foods.mealDays} 天 · 食材 ${st.foods.distinct.length} 种`
              : "—"
          }
          hint={
            st.foods.mealDays > 0
              ? coveredNutrients.length > 0
                ? `已覆盖：${coveredNutrients.map((n) => `${n.label} ${n.days} 天`).join(" · ")}`
                : "暂无营养素覆盖"
              : "本月暂无菜单记录"
          }
        />
      </div>

      {/* 菜单与营养回顾 */}
      {(st.foods.distinct.length > 0 || st.foods.safetyIssues.length > 0) && (
        <Card>
          <CardHeader>
            <CardTitle>本月食材与营养</CardTitle>
            <CardDescription>
              共 {st.foods.distinct.length} 种食材，营养来源按天统计（共 {st.foods.mealDays} 个菜单日）
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {NUTRIENTS.map((n) => {
                const days = st.nutrientDays[n.key] ?? 0;
                return (
                  <span
                    key={n.key}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs",
                      days > 0
                        ? "border-success/30 bg-success/10 text-success"
                        : "border-border text-muted-foreground"
                    )}
                  >
                    {n.label} {days} 天
                  </span>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {st.foods.distinct.map((name) => (
                <span
                  key={name}
                  className="rounded-full bg-muted px-2.5 py-1 text-xs text-foreground"
                >
                  {name}
                </span>
              ))}
            </div>
            {st.foods.safetyIssues.length > 0 && (
              <ul className="space-y-1">
                {st.foods.safetyIssues.map((it) => (
                  <li
                    key={it.name}
                    className={cn(
                      "flex items-start gap-1.5 text-xs",
                      it.flag === "avoid" ? "text-destructive" : "text-warning-foreground"
                    )}
                  >
                    <AlertTriangle className="mt-0.5 size-3 shrink-0" />
                    <span>
                      {it.name}（{SAFETY_FLAG_LABELS[it.flag]?.label ?? it.flag}）
                      {it.note ? `：${it.note}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        {/* 本月里程碑 */}
        <Card>
          <CardHeader>
            <CardTitle>本月里程碑</CardTitle>
            <CardDescription>本月计划的产检项目与已记录的实际产检</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {d.schedule.length === 0 && (
              <p className="text-sm text-muted-foreground">
                本月没有预设产检项目，按照医生安排进行即可。
              </p>
            )}
            {d.schedule.map((s) => (
              <div key={s.id} className="rounded-lg border border-border/70 px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-medium">{s.name}</span>
                  <Badge variant={s.category === "必查" ? "accent" : "secondary"}>
                    {s.category}
                  </Badge>
                  <Badge variant={statusVariant(s.status)}>
                    {CHECKUP_STATUS_LABELS[s.status] ?? s.status}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{s.description}</p>
                <div className="mt-2">
                  <CheckupStatusButtons
                    scheduleId={s.id}
                    status={s.status}
                    readOnly={!canStatus}
                  />
                </div>
              </div>
            ))}

            {d.checkups.length > 0 && (
              <div className="space-y-2 pt-1">
                <div className="text-xs font-medium text-muted-foreground">本月实际产检记录</div>
                {d.checkups.map((c) => (
                  <Link
                    key={c.id}
                    href={`/day/${c.date}`}
                    className="block rounded-lg border border-border/70 px-3 py-2 text-sm hover:bg-muted"
                  >
                    <span className="font-medium">{c.title}</span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {fmtCn(c.date)} {weekdayCn(c.date)}
                    </span>
                    {c.results && (
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        结果：{c.results}
                      </span>
                    )}
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* 下月预告 */}
        <Card>
          <CardHeader>
            <CardTitle>
              {nextMonth ? `下月预告 · 孕${nextMonth}月` : "下月预告"}
            </CardTitle>
            <CardDescription>
              {nextRange
                ? `孕${nextRange.weekStart}–${nextRange.weekEnd}周（${fmtRange(nextRange.start, nextRange.end)}）`
                : "已是最后一个月"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {nextMonth == null ? (
              <p className="text-sm text-muted-foreground">
                已进入孕10月，临近预产期，请密切关注临产信号并遵医嘱。
              </p>
            ) : d.nextSchedule.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                下月暂无预设产检项目，具体以医生安排为准。
              </p>
            ) : (
              <>
                {d.nextSchedule.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-start justify-between gap-3 rounded-lg border border-border/70 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-medium">{s.name}</span>
                        <Badge variant={s.category === "必查" ? "accent" : "secondary"}>
                          {s.category}
                        </Badge>
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {weekLabel(s.weekStart, s.weekEnd)}
                      </div>
                    </div>
                    <Badge variant={statusVariant(s.status)}>
                      {CHECKUP_STATUS_LABELS[s.status] ?? s.status}
                    </Badge>
                  </div>
                ))}
                <p className="text-xs text-muted-foreground">
                  以上为通用产检时间表参考，请以产检医生的安排为准。
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 各周回顾 */}
      <Card>
        <CardHeader>
          <CardTitle>各周回顾</CardTitle>
          <CardDescription>本月 4 个孕周的记录概况与周总结，点击查看周详情</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {d.weeks.map((w) => (
            <WeekBriefCard key={w.week} w={w} />
          ))}
        </CardContent>
      </Card>

      {/* 月总结 */}
      <Card>
        <CardHeader>
          <CardTitle>本月总结</CardTitle>
          <CardDescription>可以综合以上几周的总结，写下这个月的整体状态与变化</CardDescription>
        </CardHeader>
        <CardContent>
          <SummaryEditor
            key={month}
            type="month"
            number={month}
            initial={d.summary}
            readOnly={!canSummaries}
            rows={4}
            placeholder="例如：这个月整体平稳，体重稳步上升，开始坚持每天散步。"
          />
        </CardContent>
      </Card>

      <p className="text-center text-xs text-muted-foreground">
        数据仅用于个人记录与回顾，不构成医疗建议。
      </p>
    </div>
  );
}
