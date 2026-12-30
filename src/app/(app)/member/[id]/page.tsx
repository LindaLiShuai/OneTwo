import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  LineChart,
  ListChecks,
  Lock,
  NotebookPen,
  Pill,
} from "lucide-react";
import { MemberAvatar } from "@/components/family/member-avatar";
import {
  RecordSettingsCard,
  type RecordSettingsMember,
  type RecordSettingsTarget,
} from "@/components/family/record-settings";
import { SyncViewTarget, ViewTargetLink } from "@/components/family/view-target-link";
import { DashboardSkeleton } from "@/components/skeletons";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  getDashboardData,
  getFamilyMembersWithGrants,
  getGeneralHomeData,
  getMemberPregnancySafe,
  type GeneralHomeData,
} from "@/lib/agg";
import {
  CHECKUP_STATUS_LABELS,
  MOOD_LABELS,
  SLEEP_QUALITY_LABELS,
  SYMPTOM_LEVELS,
} from "@/lib/constants";
import { fmtFullCn, todayStr, weekdayCn } from "@/lib/dates";
import { TRIMESTER_NAMES } from "@/lib/gestation";
import { relationToViewer } from "@/lib/kinship";
import {
  enabledMetricLabels,
  getEnabledMetrics,
  hasTrendMetrics,
} from "@/lib/metrics";
import { getCloseKin } from "@/lib/tree";
import {
  canView,
  getFamilyMembers,
  getMemberById,
  requireView,
} from "@/lib/session";
import { cn, round1 } from "@/lib/utils";
import type { FamilyMember, Pregnancy } from "@/db/schema";

export const metadata: Metadata = { title: "成员主页" };

export default function MemberPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <MemberContent params={params} />
    </Suspense>
  );
}

async function MemberContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const memberId = Number(id);
  if (!Number.isInteger(memberId) || memberId <= 0) notFound();

  const ctx = await requireView();
  const member = await getMemberById(memberId);
  if (!member) notFound();

  const today = todayStr();
  const viewer = ctx.member;
  const family = await getFamilyMembers();
  const canViewTarget = await canView(ctx, member);
  const canEditSettings = ctx.isOwner || member.id === viewer.id;
  const all = canEditSettings ? await getFamilyMembersWithGrants() : [];
  const targetView = canEditSettings
    ? (all.find((m) => m.id === member.id) ?? null)
    : null;
  const owner = family.find((m) => m.role === "owner") ?? null;
  const kinLabel = relationToViewer(viewer, member, owner?.gender);

  const nodes = family.map((m) => ({
    id: m.id,
    relation: m.relation,
    generation: m.generation,
    gender: m.gender,
    role: m.role,
    fatherMemberId: m.fatherMemberId,
    motherMemberId: m.motherMemberId,
    spouseMemberId: m.spouseMemberId,
  }));
  const kin = getCloseKin(nodes, member.id);
  const memberById = new Map(family.map((m) => [m.id, m]));
  const kinLinks = [...new Set([...kin.parents, ...kin.spouses, ...kin.children])]
    .map((kid) => memberById.get(kid))
    .filter((m) => !!m)
    .map((m) => ({
      id: m.id,
      name: m.name,
      kinLabel: relationToViewer(viewer, m, owner?.gender),
    }));

  const avatarVersion = member.avatarUpdatedAt ? member.avatarUpdatedAt.getTime() : null;
  const pregnancy =
    (canViewTarget || canEditSettings) && member.module === "pregnancy"
      ? await getMemberPregnancySafe(member)
      : null;

  let body: React.ReactNode;
  if (canViewTarget) {
    if (member.module === "general") {
      body = (
        <GeneralHome
          member={member}
          kinLabel={kinLabel}
          today={today}
          canEditSettings={canEditSettings}
        />
      );
    } else {
      body = pregnancy ? (
        <PregnancyHome pregnancy={pregnancy} today={today} />
      ) : (
        <Card>
          <CardContent className="p-5 text-sm text-muted-foreground">
            成员「{member.name}」使用孕期手记，但尚未建立孕期档案。
            {canEditSettings
              ? "可在上方「记录与权限」中填写末次月经日期并保存来创建档案。"
              : `请由 ${member.name} 本人或主账号在「记录与权限」中填写末次月经日期建立档案。`}
          </CardContent>
        </Card>
      );
    }
  } else if (canEditSettings) {
    body = (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <Lock className="size-4 text-primary" />
            {member.name} 的记录仅本人可见
          </CardTitle>
          <CardDescription>成员记录默认仅本人可见、可写，主账号不默认例外</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          你可以在上方「记录与权限」中为 {member.name} 配置需要记录的项目、可见名单与代记权限；如需查看或编辑记录，请先将自己的账号加入可见名单或对应代记权限。
        </CardContent>
      </Card>
    );
  } else {
    body = (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <Lock className="size-4 text-primary" />
            该成员记录仅本人可见
          </CardTitle>
          <CardDescription>健康记录默认仅本人可见、可写</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            成员「{member.name}」的记录默认仅本人可见。如需查看，请联系 TA 在成员主页的「记录与权限」中授予可见权限。
          </p>
          <Link href="/" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <ChevronLeft className="size-4" />
            返回家族树
          </Link>
        </CardContent>
      </Card>
    );
  }

  const settingsTarget: RecordSettingsTarget | null = targetView
    ? {
        id: targetView.id,
        name: targetView.name,
        module: targetView.module,
        enabledMetrics: targetView.enabledMetrics,
        viewers: targetView.viewers,
        grants: targetView.grants,
      }
    : null;
  const settingsMembers: RecordSettingsMember[] = all.map((m) => ({
    id: m.id,
    userId: m.userId,
    name: m.name,
    role: m.role,
  }));

  return (
    <div className="space-y-4">
      {canViewTarget && (
        <SyncViewTarget memberId={member.id} currentId={ctx.target.id} />
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex items-center gap-0.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronLeft className="size-4" />
          返回家族树
        </Link>
        <p className="text-xs text-muted-foreground">
          今天是 {fmtFullCn(today)} {weekdayCn(today)}
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <MemberAvatar
            memberId={member.id}
            name={member.name}
            gender={member.gender}
            avatarVersion={avatarVersion}
            size="md"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold">{member.name}</h1>
              <Badge variant={member.id === viewer.id ? "accent" : "outline"}>{kinLabel}</Badge>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {member.id === viewer.id
                ? "这是你的今日概览"
                : canViewTarget
                  ? `正在查看 ${member.name}（${kinLabel}）的今日概览`
                  : canEditSettings
                    ? `正在管理 ${member.name}（${kinLabel}）的记录与权限`
                    : `成员 ${member.name}（${kinLabel}）的记录仅本人可见`}
            </p>
          </div>
        </div>
        {kinLinks.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground">直系亲属</span>
            {kinLinks.map((k) => (
              <ViewTargetLink
                key={k.id}
                memberId={k.id}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs transition-colors hover:border-primary/50"
              >
                {k.name}
                <span className="text-muted-foreground">{k.kinLabel}</span>
              </ViewTargetLink>
            ))}
          </div>
        )}
      </div>
      {canEditSettings && settingsTarget && (
        <RecordSettingsCard
          key={`${settingsTarget.id}:${settingsTarget.module}:${settingsTarget.enabledMetrics.join(",")}:${settingsTarget.viewers.join(",")}:${JSON.stringify(settingsTarget.grants)}`}
          target={settingsTarget}
          members={settingsMembers}
          viewerMemberId={viewer.id}
          canEdit={canEditSettings}
          today={today}
          pregnancyLmpDate={pregnancy?.lmpDate ?? null}
          pregnancyNickname={pregnancy?.nickname ?? null}
        />
      )}
      {body}
    </div>
  );
}

function statusVariant(status: string): "success" | "warning" | "secondary" | "outline" {
  if (status === "done") return "success";
  if (status === "scheduled") return "warning";
  if (status === "skipped") return "secondary";
  return "outline";
}

function weekLabel(wStart: number, wEnd: number) {
  return wStart === wEnd ? `孕${wStart}周` : `孕${wStart}–${wEnd}周`;
}

/* ---------------------------- 孕期首页 ---------------------------- */

async function PregnancyHome({ pregnancy, today }: { pregnancy: Pregnancy; today: string }) {
  const d = await getDashboardData(pregnancy, today);

  if (d.age.days < 0) {
    return (
      <Card>
        <CardContent className="p-5 text-sm text-muted-foreground">
          当前日期（{today}）早于末次月经日期（{pregnancy.lmpDate}），孕期尚未开始。请到
          <Link href="/settings" className="mx-1 text-primary underline-offset-2 hover:underline">
            设置
          </Link>
          检查档案。
        </CardContent>
      </Card>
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
    <>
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
    </>
  );
}

/* ---------------------------- 常规指标首页 ---------------------------- */

async function GeneralHome({
  member,
  kinLabel,
  today,
  canEditSettings,
}: {
  member: FamilyMember;
  kinLabel: string;
  today: string;
  canEditSettings: boolean;
}) {
  const metrics = getEnabledMetrics(member);
  if (metrics.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>尚未设置记录项目</CardTitle>
          <CardDescription>{member.name} 还没有选择需要记录的项目</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          {canEditSettings
            ? "请在上方「记录与权限」中选择需要记录的项目（体重、血压、血糖、心率、体温、血氧、睡眠或用药记录）。设置后即可在此记录今日数据、查看趋势与用药情况。"
            : `请由 ${member.name} 本人或主账号在「记录与权限」中选择需要记录的项目（体重、血压、血糖、心率、体温、血氧、睡眠或用药记录）。设置后即可在此记录今日数据、查看趋势与用药情况。`}
        </CardContent>
      </Card>
    );
  }

  const d: GeneralHomeData = await getGeneralHomeData(member.id, today, metrics);
  const recordedToday = d.todayRecord != null || d.todayMeds.length > 0;
  const hasMetricsGroup = metrics.some((k) => k !== "medications");
  const hasMeds = metrics.includes("medications");
  const showTrends = hasTrendMetrics(metrics);
  const enabledText = enabledMetricLabels(metrics).join("、");
  const trendText = enabledMetricLabels(metrics.filter((k) => k !== "medications")).join(" · ");
  const todayEntryHint =
    hasMetricsGroup && hasMeds ? "指标 · 用药" : hasMeds ? "记录用药" : "记录指标";
  const statusText =
    d.todayMeds.length > 0
      ? `今日用药 ${d.todayMeds.length} 次`
      : `已启用 ${metrics.length} 项记录`;

  return (
    <>
      <Card className="overflow-hidden border-primary/20 bg-gradient-to-br from-primary/10 via-card to-card">
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-primary">常规记录</h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {member.name} · {kinLabel}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">已启用：{enabledText}</p>
            </div>
            <div className="rounded-xl border border-border/60 bg-card/70 px-4 py-3 text-right shadow-xs">
              <p className="text-xs text-muted-foreground">今日状态</p>
              <p className="text-lg font-semibold">{recordedToday ? "已记录" : "未记录"}</p>
              <p className="text-xs text-primary">{statusText}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2">
        <Link
          href={`/day/${today}`}
          className="group rounded-xl border border-primary/30 bg-card p-4 shadow-xs transition-colors hover:border-primary/60"
        >
          <NotebookPen className="size-5 text-primary" />
          <div className="mt-2 font-medium">记录今天</div>
          <div className="text-xs text-muted-foreground">
            {recordedToday ? "今天已记录，点击补充" : todayEntryHint}
          </div>
        </Link>
        {showTrends && (
          <Link
            href="/trends"
            className="group rounded-xl border border-border bg-card p-4 shadow-xs transition-colors hover:border-primary/50"
          >
            <LineChart className="size-5 text-primary" />
            <div className="mt-2 font-medium">趋势图</div>
            <div className="text-xs text-muted-foreground">{trendText}</div>
          </Link>
        )}
      </div>

      <div className={cn("grid gap-4", hasMeds && "lg:grid-cols-2")}>
        <Card>
          <CardHeader>
            <CardTitle>近 7 天概览</CardTitle>
            <CardDescription>按已启用的记录项目统计</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-2 text-sm">
              {hasMetricsGroup && (
                <div className="rounded-lg bg-muted/60 px-3 py-2">
                  <div className="text-xs text-muted-foreground">近 7 天记录</div>
                  <div className="font-medium">{d.recordedDays7} 天</div>
                </div>
              )}
              {hasMetricsGroup && metrics.includes("weight") && (
                <div className="rounded-lg bg-muted/60 px-3 py-2">
                  <div className="text-xs text-muted-foreground">最近体重</div>
                  <div className="font-medium">
                    {d.lastWeight ? `${d.lastWeight.value} kg` : "—"}
                    {d.lastWeight && (
                      <span className="ml-1.5 text-xs text-muted-foreground">
                        {d.lastWeight.date}
                      </span>
                    )}
                  </div>
                </div>
              )}
              {hasMetricsGroup && metrics.includes("bp") && (
                <div className="rounded-lg bg-muted/60 px-3 py-2">
                  <div className="text-xs text-muted-foreground">最近血压</div>
                  <div className="font-medium">
                    {d.lastBp ? `${d.lastBp.sys}/${d.lastBp.dia} mmHg` : "—"}
                    {d.lastBp && (
                      <span className="ml-1.5 text-xs text-muted-foreground">{d.lastBp.date}</span>
                    )}
                  </div>
                </div>
              )}
              {hasMetricsGroup && (
                <div className="rounded-lg bg-muted/60 px-3 py-2">
                  <div className="text-xs text-muted-foreground">累计记录</div>
                  <div className="font-medium">{d.totalRecords} 天</div>
                </div>
              )}
              {hasMeds && (
                <div className="rounded-lg bg-muted/60 px-3 py-2">
                  <div className="text-xs text-muted-foreground">累计用药</div>
                  <div className="font-medium">{d.totalMeds} 条</div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {hasMeds && (
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-1.5">
                  <Pill className="size-4 text-primary" />
                  今日用药
                </CardTitle>
                <CardDescription>记录药品、剂量与服用时间</CardDescription>
              </div>
              <Link
                href={`/day/${today}`}
                className="inline-flex items-center text-sm text-primary hover:underline"
              >
                去记录 <ChevronRight className="size-4" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {d.todayMeds.length === 0 ? (
                <p className="text-sm text-muted-foreground">今天还没有用药记录。</p>
              ) : (
                d.todayMeds.map((med) => (
                  <div
                    key={med.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2 text-sm"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      {med.time && (
                        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                          {med.time}
                        </span>
                      )}
                      <span className="truncate font-medium">{med.name}</span>
                      {med.dose && (
                        <span className="truncate text-xs text-muted-foreground">{med.dose}</span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        {metrics.includes("sleep") &&
          `睡眠质量选项：${Object.entries(SLEEP_QUALITY_LABELS).map(([, l]) => l).join(" / ")}。`}
        本工具仅用于记录与回顾，不构成医疗建议；指标异常请及时咨询医生。
      </p>
    </>
  );
}
