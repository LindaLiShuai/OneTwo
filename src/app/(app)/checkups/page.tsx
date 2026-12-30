import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { CheckupsSkeleton } from "@/components/skeletons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckupStatusButtons } from "@/components/checkup-status-buttons";
import { getAllCheckups, getAllScheduleWithStatus, getMemberPregnancySafe } from "@/lib/agg";
import { CHECKUP_STATUS_LABELS } from "@/lib/constants";
import { fmtCn, todayStr, weekdayCn } from "@/lib/dates";
import { TRIMESTER_NAMES, type Trimester, trimesterOfWeek } from "@/lib/gestation";
import { canWrite, requireView } from "@/lib/session";

export const metadata: Metadata = { title: "产检" };

function statusVariant(status: string): "success" | "warning" | "secondary" | "outline" {
  if (status === "done") return "success";
  if (status === "scheduled") return "warning";
  if (status === "skipped") return "secondary";
  return "outline";
}

function weekLabel(wStart: number, wEnd: number) {
  return wStart === wEnd ? `孕${wStart}周` : `孕${wStart}–${wEnd}周`;
}

const TRIMESTER_GROUPS: { trimester: Trimester; range: string }[] = [
  { trimester: 1, range: "孕1–11周" },
  { trimester: 2, range: "孕12–31周" },
  { trimester: 3, range: "孕32周起" },
];

export default function CheckupsPage() {
  return (
    <Suspense fallback={<CheckupsSkeleton />}>
      <CheckupsContent />
    </Suspense>
  );
}

async function CheckupsContent() {
  const ctx = await requireView();
  const target = ctx.target;
  const today = todayStr();

  if (target.module !== "pregnancy") {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">产检时间表</h1>
        <Card>
          <CardContent className="p-5 text-sm text-muted-foreground">
            成员「{target.name}」使用常规记录，没有产检计划。可以回到
            <Link href="/" className="mx-1 text-primary underline-offset-2 hover:underline">
              家族树
            </Link>
            切换到孕期成员查看。
          </CardContent>
        </Card>
      </div>
    );
  }

  const pregnancy = await getMemberPregnancySafe(target);
  if (!pregnancy) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">产检时间表</h1>
        <Card>
          <CardContent className="p-5 text-sm text-muted-foreground">
            成员「{target.name}」使用孕期手记，但尚未建立孕期档案，暂无产检计划。请前往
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

  const [items, checkups, canStatus] = await Promise.all([
    getAllScheduleWithStatus(pregnancy.id),
    getAllCheckups(pregnancy.id),
    canWrite(ctx, target, "checkups_status"),
  ]);

  const doneCount = items.filter((s) => s.status === "done").length;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">产检时间表</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          通用产检项目按孕周自动匹配，已完成 {doneCount}/{items.length} 项
        </p>
        {!ctx.isSelf && (
          <p className="mt-1 text-xs text-muted-foreground">
            正在查看 {target.name}（{target.relation}）的产检记录
          </p>
        )}
      </div>

      {TRIMESTER_GROUPS.map(({ trimester, range }) => {
        const group = items.filter((s) => trimesterOfWeek(s.weekStart) === trimester);
        if (group.length === 0) return null;
        return (
          <Card key={trimester}>
            <CardHeader>
              <CardTitle>{TRIMESTER_NAMES[trimester]}</CardTitle>
              <CardDescription>{range}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {group.map((s) => (
                <div key={s.id} className="rounded-lg border border-border/70 px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-medium">{s.name}</span>
                    <Badge variant={s.category === "必查" ? "accent" : "secondary"}>
                      {s.category}
                    </Badge>
                    <Badge variant={statusVariant(s.status)}>
                      {CHECKUP_STATUS_LABELS[s.status] ?? s.status}
                    </Badge>
                    <span className="ml-auto text-xs text-muted-foreground">
                      {weekLabel(s.weekStart, s.weekEnd)}
                    </span>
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
            </CardContent>
          </Card>
        );
      })}

      <Card>
        <CardHeader>
          <CardTitle>实际产检记录</CardTitle>
          <CardDescription>在每日记录页添加的产检结果与医嘱，按日期倒序</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {checkups.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              还没有产检记录。到任意一天（如
              <Link
                href={`/day/${today}`}
                className="mx-1 text-primary underline-offset-2 hover:underline"
              >
                今天
              </Link>
              ）的页面，在「产检记录」中填写检查结果与医生叮嘱。
            </p>
          ) : (
            checkups.map((c) => (
              <Link
                key={c.id}
                href={`/day/${c.date}`}
                className="block rounded-lg border border-border/70 px-3 py-2 hover:bg-muted"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium">{c.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {fmtCn(c.date)} {weekdayCn(c.date)}
                  </span>
                </div>
                {c.results && (
                  <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">
                    结果：{c.results}
                  </p>
                )}
                {c.doctorNotes && (
                  <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">
                    医嘱：{c.doctorNotes}
                  </p>
                )}
              </Link>
            ))
          )}
        </CardContent>
      </Card>

      <p className="text-center text-xs text-muted-foreground">
        以上为通用孕期产检时间表，仅供参考，请以产检医生的具体安排为准。
      </p>
    </div>
  );
}
