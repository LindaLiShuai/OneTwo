import { Suspense } from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight, LineChart, ListChecks, NotebookPen } from "lucide-react";
import { DashboardSkeleton } from "@/components/skeletons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { getDashboardData } from "@/lib/agg";
import { CHECKUP_STATUS_LABELS, MOOD_LABELS, SYMPTOM_LEVELS } from "@/lib/constants";
import { fmtFullCn, todayStr, weekdayCn } from "@/lib/dates";
import { TRIMESTER_NAMES } from "@/lib/gestation";
import { requireSession } from "@/lib/session";
import { round1 } from "@/lib/utils";

function statusVariant(status: string): "success" | "warning" | "secondary" | "outline" {
  if (status === "done") return "success";
  if (status === "scheduled") return "warning";
  if (status === "skipped") return "secondary";
  return "outline";
}

function weekLabel(wStart: number, wEnd: number) {
  return wStart === wEnd ? `孕${wStart}周` : `孕${wStart}–${wEnd}周`;
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  const { user, pregnancy } = await requireSession();
  const today = todayStr();
  const d = await getDashboardData(pregnancy, today);
  const greeting = user.displayName ? `你好，${user.displayName}` : "你好";

  if (d.age.days < 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">{greeting}</h1>
        <Card>
          <CardContent className="p-5 text-sm text-muted-foreground">
            当前日期（{today}）早于末次月经日期（{pregnancy.lmpDate}），孕期尚未开始。请到
            <Link href="/settings" className="mx-1 text-primary underline-offset-2 hover:underline">
              设置
            </Link>
            检查档案。
          </CardContent>
        </Card>
      </div>
    );
  }

  const progress = Math.min(100, Math.round((d.age.days / 280) * 100));
  const wd = d.weekData!;
  const md = d.monthData!;

  const weightDelta =
    wd.stats.weight.last != null && wd.prevWeight
      ? round1(wd.stats.weight.last - wd.prevWeight.weightKg)
      : null;

  const doneCount = md.schedule.filter((s) => s.status === "done").length;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {greeting}，今天是 {fmtFullCn(today)} {weekdayCn(today)}
      </p>

      {/* 孕周大卡 */}
      <Card className="overflow-hidden border-primary/20 bg-gradient-to-br from-primary/10 via-card to-card">
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-primary">{d.age.label}</h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                孕{d.month}月 · {TRIMESTER_NAMES[d.trimester]} · {pregnancy.nickname}
              </p>
            </div>
            <div className="rounded-xl border border-border/60 bg-card/70 px-4 py-3 text-right shadow-xs">
              <p className="text-xs text-muted-foreground">预产期</p>
              <p className="text-lg font-semibold">{d.edd}</p>
              <p className="text-xs text-primary">
                {d.daysLeft >= 0 ? `还有 ${d.daysLeft} 天` : `已超过预产期 ${-d.daysLeft} 天`}
              </p>
            </div>
          </div>
          <div className="mt-5 space-y-1.5">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>孕程进度</span>
              <span>{progress}%</span>
            </div>
            <Progress value={progress} />
          </div>
        </CardContent>
      </Card>

      {/* 快捷入口 */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Link
          href={`/day/${today}`}
          className="group rounded-xl border border-primary/30 bg-card p-4 shadow-xs transition-colors hover:border-primary/60"
        >
          <NotebookPen className="size-5 text-primary" />
          <div className="mt-2 font-medium">记录今天</div>
          <div className="text-xs text-muted-foreground">
            {d.todayRecorded ? "今天已记录，点击补充" : "指标 · 菜单 · 笔记"}
          </div>
        </Link>
        <Link
          href={`/week/${d.week}`}
          className="group rounded-xl border border-border bg-card p-4 shadow-xs transition-colors hover:border-primary/50"
        >
          <CalendarDays className="size-5 text-primary" />
          <div className="mt-2 font-medium">本周 · 孕{d.week}周</div>
          <div className="text-xs text-muted-foreground">
            已记录 {wd.stats.recordedDays}/7 天
          </div>
        </Link>
        <Link
          href={`/month/${d.month}`}
          className="group rounded-xl border border-border bg-card p-4 shadow-xs transition-colors hover:border-primary/50"
        >
          <ListChecks className="size-5 text-primary" />
          <div className="mt-2 font-medium">本月 · 孕{d.month}月</div>
          <div className="text-xs text-muted-foreground">
            已记录 {md.stats.recordedDays}/28 天
          </div>
        </Link>
        <Link
          href="/trends"
          className="group rounded-xl border border-border bg-card p-4 shadow-xs transition-colors hover:border-primary/50"
        >
          <LineChart className="size-5 text-primary" />
          <div className="mt-2 font-medium">趋势图</div>
          <div className="text-xs text-muted-foreground">体重 · 血压 · 血糖 · 胎动</div>
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* 本周速览 */}
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>本周速览 · 孕{d.week}周</CardTitle>
              <CardDescription>
                {wd.range.start} 至 {wd.range.end}
              </CardDescription>
            </div>
            <Link
              href={`/week/${d.week}`}
              className="inline-flex items-center text-sm text-primary hover:underline"
            >
              详情 <ChevronRight className="size-4" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {wd.stats.recordedDays === 0 ? (
              <p className="text-muted-foreground">本周还没有记录，点「记录今天」开始吧。</p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-muted/60 px-3 py-2">
                    <div className="text-xs text-muted-foreground">体重</div>
                    <div className="font-medium">
                      {wd.stats.weight.last != null ? `${wd.stats.weight.last} kg` : "—"}
                      {weightDelta != null && (
                        <span className="ml-1.5 text-xs text-muted-foreground">
                          较上周 {weightDelta > 0 ? "+" : ""}
                          {weightDelta} kg
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="rounded-lg bg-muted/60 px-3 py-2">
                    <div className="text-xs text-muted-foreground">症状</div>
                    <div className="font-medium">
                      {wd.stats.symptoms.nauseaDays > 0
                        ? `孕吐 ${wd.stats.symptoms.nauseaDays} 天`
                        : wd.stats.symptoms.fatigueDays > 0
                          ? `疲劳 ${wd.stats.symptoms.fatigueDays} 天`
                          : wd.stats.symptoms.edemaDays > 0
                            ? `水肿 ${wd.stats.symptoms.edemaDays} 天`
                            : "无明显不适"}
                    </div>
                  </div>
                  <div className="rounded-lg bg-muted/60 px-3 py-2">
                    <div className="text-xs text-muted-foreground">心情</div>
                    <div className="font-medium">
                      {wd.stats.mood.avg != null
                        ? `${wd.stats.mood.avg} 分（${MOOD_LABELS[Math.round(wd.stats.mood.avg)]}）`
                        : "—"}
                    </div>
                  </div>
                  <div className="rounded-lg bg-muted/60 px-3 py-2">
                    <div className="text-xs text-muted-foreground">菜单</div>
                    <div className="font-medium">
                      {wd.stats.foods.distinct.length > 0
                        ? `${wd.stats.foods.distinct.length} 种食材`
                        : "—"}
                    </div>
                  </div>
                </div>
                {wd.summary ? (
                  <blockquote className="border-l-2 border-primary/50 pl-3 text-muted-foreground">
                    「{wd.summary}」
                  </blockquote>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    还没有写本周总结，可以在周页面用一句话记录这周的状态。
                  </p>
                )}
              </>
            )}
          </CardContent>
        </Card>

        {/* 产检提醒 */}
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>产检提醒</CardTitle>
              <CardDescription>按孕周自动匹配的近期事项</CardDescription>
            </div>
            <Link
              href="/checkups"
              className="inline-flex items-center text-sm text-primary hover:underline"
            >
              全部 <ChevronRight className="size-4" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {d.upcoming.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                没有待办产检项目。可到「产检」页查看完整时间表。
              </p>
            ) : (
              d.upcoming.map((s) => {
                const inProgress = s.weekStart <= d.week && s.weekEnd >= d.week;
                return (
                  <div
                    key={s.id}
                    className="flex items-start justify-between gap-3 rounded-lg border border-border/70 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-medium">{s.name}</span>
                        {inProgress && <Badge variant="accent">进行中</Badge>}
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {weekLabel(s.weekStart, s.weekEnd)} · {s.category}
                      </div>
                    </div>
                    <Badge variant={statusVariant(s.status)}>
                      {CHECKUP_STATUS_LABELS[s.status] ?? s.status}
                    </Badge>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* 本月概览 */}
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle>本月概览 · 孕{d.month}月</CardTitle>
            <CardDescription>
              {md.range.start} 至 {md.range.end}（孕{md.range.weekStart}–{md.range.weekEnd}周）
            </CardDescription>
          </div>
          <Link
            href={`/month/${d.month}`}
            className="inline-flex items-center text-sm text-primary hover:underline"
          >
            详情 <ChevronRight className="size-4" />
          </Link>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg bg-muted/60 px-3 py-2">
              <div className="text-xs text-muted-foreground">记录天数</div>
              <div className="font-medium">{md.stats.recordedDays} 天</div>
            </div>
            <div className="rounded-lg bg-muted/60 px-3 py-2">
              <div className="text-xs text-muted-foreground">体重变化</div>
              <div className="font-medium">
                {md.stats.weight.change != null
                  ? `${md.stats.weight.change > 0 ? "+" : ""}${md.stats.weight.change} kg`
                  : "—"}
              </div>
            </div>
            <div className="rounded-lg bg-muted/60 px-3 py-2">
              <div className="text-xs text-muted-foreground">产检完成</div>
              <div className="font-medium">
                {md.schedule.length > 0 ? `${doneCount}/${md.schedule.length} 项` : "本月无计划"}
              </div>
            </div>
            <div className="rounded-lg bg-muted/60 px-3 py-2">
              <div className="text-xs text-muted-foreground">菜单天数</div>
              <div className="font-medium">{md.stats.foods.mealDays} 天</div>
            </div>
          </div>
          {md.stats.symptoms.nauseaDays > 0 && (
            <p className="text-xs text-muted-foreground">
              本月出现恶心/孕吐 {md.stats.symptoms.nauseaDays} 天
              {md.stats.symptoms.nauseaMax > 0 &&
                `（最高：${SYMPTOM_LEVELS[md.stats.symptoms.nauseaMax]}）`}
            </p>
          )}
          {md.summary && (
            <blockquote className="border-l-2 border-primary/50 pl-3 text-muted-foreground">
              「{md.summary}」
            </blockquote>
          )}
        </CardContent>
      </Card>

      <p className="text-center text-xs text-muted-foreground">
        本工具仅用于个人记录与回顾，所有提醒与参考范围不构成医疗建议；指标异常请及时咨询医生。
      </p>
    </div>
  );
}
