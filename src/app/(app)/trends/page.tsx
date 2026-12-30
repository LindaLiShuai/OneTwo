import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { GeneralTrendsCharts } from "@/components/charts/general-trends-charts";
import { TrendsCharts } from "@/components/charts/trends-charts";
import { TrendsSkeleton } from "@/components/skeletons";
import { getGeneralTrendsData, getMemberPregnancySafe, getTrendsData } from "@/lib/agg";
import { todayStr } from "@/lib/dates";
import {
  GENERAL_METRICS,
  getEnabledMetrics,
  hasTrendMetrics,
  type GeneralMetricKey,
} from "@/lib/metrics";
import { requireView } from "@/lib/session";

export const metadata: Metadata = { title: "趋势图" };

export default function TrendsPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">趋势图</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          根据每日记录自动生成，随记录实时更新
        </p>
      </div>

      <Suspense fallback={<TrendsSkeleton />}>
        <TrendsContent />
      </Suspense>
    </div>
  );
}

async function TrendsContent() {
  const ctx = await requireView();
  const target = ctx.target;
  const today = todayStr();
  const hint = !ctx.isSelf ? (
    <p className="text-xs text-muted-foreground">
      正在查看 {target.name}（{target.relation}）的趋势
    </p>
  ) : null;

  if (target.module === "general") {
    const metrics = getEnabledMetrics(target);
    if (metrics.length === 0) {
      return (
        <>
          {hint}
          <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
            成员「{target.name}」尚未设置记录项目。请前往
            <Link
              href={`/member/${target.id}`}
              className="mx-1 text-primary underline-offset-2 hover:underline"
            >
              成员主页
            </Link>
            的「记录与权限」选择需要记录的项目，之后这里会自动生成趋势图。
          </p>
        </>
      );
    }
    if (!hasTrendMetrics(metrics)) {
      return (
        <>
          {hint}
          <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
            当前仅启用了用药记录，没有可绘制的趋势图。如需查看指标趋势，请在
            <Link
              href={`/member/${target.id}`}
              className="mx-1 text-primary underline-offset-2 hover:underline"
            >
              成员主页
            </Link>
            的「记录与权限」中启用体重、血压等指标。
          </p>
        </>
      );
    }
    const data = await getGeneralTrendsData(target.id);
    const has = (k: GeneralMetricKey) => metrics.includes(k);
    const hasAny =
      (has("weight") && data.weightPoints.length > 0) ||
      (has("bp") && data.bpPoints.length > 0) ||
      (has("glucose") && data.glucosePoints.length > 0) ||
      (has("heartRate") && data.heartRatePoints.length > 0) ||
      (has("temperature") && data.temperaturePoints.length > 0) ||
      (has("spo2") && data.spo2Points.length > 0) ||
      (has("sleep") && data.sleepPoints.length > 0);
    const trendLabels = GENERAL_METRICS.filter(
      (m) => m.trend && metrics.includes(m.key)
    ).map((m) => m.shortLabel);
    return (
      <>
        {hint}
        {!hasAny && (
          <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
            还没有可绘制的数据。在
            <Link
              href={`/day/${today}`}
              className="mx-1 text-primary underline-offset-2 hover:underline"
            >
              记录今天
            </Link>
            填写{trendLabels.join("、")}后，这里会自动生成趋势图。
          </p>
        )}
        <GeneralTrendsCharts data={data} enabledMetrics={metrics} />
        <p className="text-center text-xs text-muted-foreground">
          {metrics.includes("bp") && "血压警戒线为 140/90 mmHg；"}
          所有参考范围仅作提示，不构成医疗建议，异常请及时咨询医生。
        </p>
      </>
    );
  }

  const pregnancy = await getMemberPregnancySafe(target);
  if (!pregnancy) {
    return (
      <>
        {hint}
        <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          成员「{target.name}」使用孕期手记，但尚未建立孕期档案。请前往
          <Link
            href={`/member/${target.id}`}
            className="mx-1 text-primary underline-offset-2 hover:underline"
          >
            成员主页
          </Link>
          的「记录与权限」填写末次月经日期创建档案。
        </p>
      </>
    );
  }
  const data = await getTrendsData(pregnancy);
  const hasAny =
    data.weightPoints.length +
      data.bpPoints.length +
      data.glucosePoints.length +
      data.fetalPoints.length +
      data.hcgPoints.length +
      data.progesteronePoints.length >
    0;

  return (
    <>
      {hint}
      {!hasAny && (
        <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          还没有可绘制的数据。在
          <Link
            href={`/day/${today}`}
            className="mx-1 text-primary underline-offset-2 hover:underline"
          >
            记录今天
          </Link>
          中记录体重、血压、血糖、胎动或早孕抽血指标（HCG、孕酮）后，这里会自动生成趋势图。
        </p>
      )}
      <TrendsCharts data={data} />
      <p className="text-center text-xs text-muted-foreground">
        体重参考区间基于中国 WS/T 801-2022 与孕前 BMI，血压警戒线为 140/90 mmHg；所有参考范围仅作提示，不构成医疗建议，异常请及时咨询医生。
      </p>
    </>
  );
}
