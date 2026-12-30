import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { WeekSkeleton } from "@/components/skeletons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckupStatusButtons } from "@/components/checkup-status-buttons";
import { SummaryEditor } from "@/components/summary-editor";
import { getMemberPregnancySafe, getWeekData, type DayBundle } from "@/lib/agg";
import {
  CHECKUP_STATUS_LABELS,
  MOOD_LABELS,
  NUTRIENTS,
  SAFETY_FLAG_LABELS,
  SYMPTOM_LEVELS,
} from "@/lib/constants";
import { fmtCn, fmtRange, todayStr, weekdayCn } from "@/lib/dates";
import { MAX_WEEK, TRIMESTER_NAMES, gestAgeAt, trimesterOfWeek } from "@/lib/gestation";
import { canWrite, requireView } from "@/lib/session";
import { cn, round1 } from "@/lib/utils";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ week: string }>;
}): Promise<Metadata> {
  const { week } = await params;
  return { title: `孕${week}周` };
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

function daySnippet(b: DayBundle): string {
  const parts: string[] = [];
  const r = b.record;
  if (r) {
    if (r.weightKg != null) parts.push(`${r.weightKg}kg`);
    if (r.nausea != null && r.nausea > 0) parts.push(`孕吐${SYMPTOM_LEVELS[r.nausea]}`);
    if (r.mood != null) parts.push(`心情${MOOD_LABELS[r.mood]}`);
    const notes = (r.notes ?? "").trim();
    if (notes) parts.push(notes.length > 16 ? notes.slice(0, 16) + "…" : notes);
  }
  const mealCount = b.meals.reduce((a, m) => a + m.items.length, 0);
  if (mealCount > 0) parts.push(`菜单${mealCount}项`);
  return parts.length > 0 ? parts.join(" · ") : "未记录";
}

export default function WeekPage({ params }: { params: Promise<{ week: string }> }) {
  return (
    <Suspense fallback={<WeekSkeleton />}>
      <WeekContent params={params} />
    </Suspense>
  );
}

async function WeekContent({ params }: { params: Promise<{ week: string }> }) {
  const { week: weekParam } = await params;
  const week = Number(weekParam);
  if (!/^\d+$/.test(weekParam) || !Number.isInteger(week) || week < 0 || week > MAX_WEEK) {
    notFound();
  }

  const ctx = await requireView();
  if (ctx.target.module !== "pregnancy") redirect(`/member/${ctx.target.id}`);
  const pregnancy = await getMemberPregnancySafe(ctx.target);
  if (!pregnancy) redirect(`/member/${ctx.target.id}`);
  const [d, canStatus, canSummaries] = await Promise.all([
    getWeekData(pregnancy, week),
    canWrite(ctx, ctx.target, "checkups_status"),
    canWrite(ctx, ctx.target, "summaries"),
  ]);
  const lmp = pregnancy.lmpDate;
  const today = todayStr();
  const todayWeek = Math.floor((Date.parse(today) - Date.parse(lmp)) / 86400000 / 7);
  const isCurrent = todayWeek === week;
  const trimester = trimesterOfWeek(week);
  const st = d.stats;

  const weightDelta =
    st.weight.last != null && d.prevWeight
      ? round1(st.weight.last - d.prevWeight.weightKg)
      : null;

  return (
    <div className="space-y-4">
      {/* 头部导航 */}
      <div className="flex items-center justify-between gap-2">
        {week > 0 ? (
          <Link href={`/week/${week - 1}`} className={navLinkClass}>
            <ChevronLeft className="size-3.5" />
            上一周
          </Link>
        ) : (
          <span className={navDisabledClass}>
            <ChevronLeft className="size-3.5" />
            上一周
          </span>
        )}
        <div className="text-center">
          <h1 className="text-xl font-semibold">孕{week}周</h1>
          <div className="mt-1 text-sm text-muted-foreground">
            {fmtRange(d.range.start, d.range.end)}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
            <Badge variant="accent">{TRIMESTER_NAMES[trimester]}</Badge>
            <Link href={`/month/${d.month}`}>
              <Badge variant="outline" className="hover:bg-muted">
                孕{d.month}月
              </Badge>
            </Link>
            {isCurrent && <Badge>本周</Badge>}
          </div>
        </div>
        {week < MAX_WEEK ? (
          <Link href={`/week/${week + 1}`} className={navLinkClass}>
            下一周
            <ChevronRight className="size-3.5" />
          </Link>
        ) : (
          <span className={navDisabledClass}>
            下一周
            <ChevronRight className="size-3.5" />
          </span>
        )}
      </div>

      {!ctx.isSelf && (
        <p className="text-center text-xs text-muted-foreground">
          正在查看 {ctx.target.name}（{ctx.target.relation}）的记录
        </p>
      )}

      {/* 自动聚合统计 */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard
          title="体重"
          value={st.weight.last != null ? `${st.weight.last} kg` : "—"}
          hint={
            st.weight.count === 0
              ? "本周暂无体重记录"
              : [
                  `本周记录 ${st.weight.count} 次`,
                  weightDelta != null
                    ? `较上周（${d.prevWeight!.weightKg} kg）${weightDelta > 0 ? "+" : ""}${weightDelta} kg`
                    : null,
                  st.weight.change != null && st.weight.count > 1
                    ? `周内变化 ${st.weight.change > 0 ? "+" : ""}${st.weight.change} kg`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")
          }
        />
        <StatCard
          title="血压"
          value={st.bp.avgSys != null ? `${st.bp.avgSys}/${st.bp.avgDia} mmHg` : "—"}
          hint={
            st.bp.count > 0
              ? `测量 ${st.bp.count} 次 · 最高 ${st.bp.maxSys}/${st.bp.maxDia}`
              : "本周暂无血压记录"
          }
          warn={
            st.bp.highCount > 0
              ? `有 ${st.bp.highCount} 次达到 140/90 警戒值，建议咨询医生`
              : undefined
          }
        />
        <StatCard
          title="血糖"
          value={
            st.glucose.fastCount + st.glucose.postCount > 0
              ? `空腹 ${st.glucose.avgFasting ?? "—"} / 餐后 ${st.glucose.avgPost ?? "—"}`
              : "—"
          }
          hint={
            st.glucose.fastCount + st.glucose.postCount > 0
              ? `空腹 ${st.glucose.fastCount} 次 · 餐后 ${st.glucose.postCount} 次（mmol/L）`
              : "本周暂无血糖记录"
          }
        />
        <StatCard
          title="胎动"
          value={st.fetal.daysCounted > 0 ? `共 ${st.fetal.totalCount} 次` : "—"}
          hint={
            st.fetal.daysCounted > 0
              ? `记录 ${st.fetal.daysCounted} 天 · 日均 ${st.fetal.avgPerDay} 次${
                  st.fetal.totalMinutes > 0 ? ` · 累计 ${st.fetal.totalMinutes} 分钟` : ""
                }`
              : "本周暂无胎动记录"
          }
        />
        <StatCard
          title="睡眠与心情"
          value={st.sleep.avgHours != null ? `睡眠 ${st.sleep.avgHours} 小时` : "—"}
          hint={[
            st.mood.avg != null
              ? `心情 ${st.mood.avg}（${MOOD_LABELS[Math.round(st.mood.avg)]}）`
              : null,
            st.sleep.avgQuality != null ? `睡眠质量均值 ${st.sleep.avgQuality}/3` : null,
          ]
            .filter(Boolean)
            .join(" · ") || "本周暂无睡眠/心情记录"}
        />
        <StatCard
          title="症状"
          value={
            st.symptoms.nauseaDays + st.symptoms.fatigueDays + st.symptoms.edemaDays > 0
              ? `恶心 ${st.symptoms.nauseaDays} 天 · 疲劳 ${st.symptoms.fatigueDays} 天 · 水肿 ${st.symptoms.edemaDays} 天`
              : st.recordedDays > 0
                ? "无明显不适"
                : "—"
          }
          hint={
            st.symptoms.nauseaMax > 0 || st.symptoms.fatigueMax > 0 || st.symptoms.edemaMax > 0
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
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        {/* 本周产检与提醒 */}
        <Card>
          <CardHeader>
            <CardTitle>本周产检与提醒</CardTitle>
            <CardDescription>按孕周自动匹配的产检项目，可标记完成状态</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {d.schedule.length === 0 && (
              <p className="text-sm text-muted-foreground">本周没有计划的产检项目。</p>
            )}
            {d.schedule.map((s) => (
              <div key={s.id} className="rounded-lg border border-border/70 px-3 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-medium">{s.name}</span>
                    <Badge variant={s.category === "必查" ? "accent" : "secondary"}>
                      {s.category}
                    </Badge>
                    <Badge variant={statusVariant(s.status)}>
                      {CHECKUP_STATUS_LABELS[s.status] ?? s.status}
                    </Badge>
                  </div>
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
                <div className="text-xs font-medium text-muted-foreground">本周实际产检记录</div>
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

        {/* 菜单回顾 */}
        <Card>
          <CardHeader>
            <CardTitle>菜单回顾</CardTitle>
            <CardDescription>
              {st.foods.mealDays > 0
                ? `本周有 ${st.foods.mealDays} 天菜单记录，共 ${st.foods.distinct.length} 种食材`
                : "本周还没有菜单记录"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {st.foods.distinct.length > 0 && (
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
            )}

            {st.foods.mealDays > 0 && (
              <div>
                <div className="mb-1.5 text-xs font-medium text-muted-foreground">
                  营养来源覆盖（按天计，共 {st.foods.mealDays} 个菜单日）
                </div>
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
              </div>
            )}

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
      </div>

      {/* 每日明细 */}
      <Card>
        <CardHeader>
          <CardTitle>每日明细</CardTitle>
          <CardDescription>点击任意一天进入当日记录</CardDescription>
        </CardHeader>
        <CardContent className="space-y-1.5">
          {d.bundles.map((b) => {
            const snippet = daySnippet(b);
            const isToday = b.date === today;
            return (
              <Link
                key={b.date}
                href={`/day/${b.date}`}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 transition-colors hover:bg-muted",
                  isToday ? "border-primary/40 bg-primary/5" : "border-border/70"
                )}
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">
                    {fmtCn(b.date)} {weekdayCn(b.date)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {gestAgeAt(lmp, b.date).label}
                  </span>
                  {isToday && <Badge variant="accent">今天</Badge>}
                </div>
                <div className="flex min-w-0 items-center gap-1">
                  <span
                    className={cn(
                      "truncate text-xs",
                      snippet === "未记录" ? "text-muted-foreground/70" : "text-muted-foreground"
                    )}
                  >
                    {snippet}
                  </span>
                  <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" />
                </div>
              </Link>
            );
          })}
        </CardContent>
      </Card>

      {/* 周总结 */}
      <Card>
        <CardHeader>
          <CardTitle>本周总结</CardTitle>
          <CardDescription>用一两句话概括这周的状态，月总结会引用它</CardDescription>
        </CardHeader>
        <CardContent>
          <SummaryEditor
            key={week}
            type="week"
            number={week}
            initial={d.summary}
            readOnly={!canSummaries}
            placeholder="例如：这周胃口恢复，但晚上睡不好。"
          />
        </CardContent>
      </Card>
    </div>
  );
}
