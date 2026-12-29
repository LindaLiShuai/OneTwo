import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { GeneralTrendsCharts } from "@/components/charts/general-trends-charts";
import { TrendsCharts } from "@/components/charts/trends-charts";
import { TrendsSkeleton } from "@/components/skeletons";
import { getGeneralTrendsData, getMemberPregnancySafe, getTrendsData } from "@/lib/agg";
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
  const hint = !ctx.isSelf ? (
    <p className="text-xs text-muted-foreground">
      正在查看 {target.name}（{target.relation}）的趋势
    </p>
  ) : null;

  if (target.module === "general") {
    const data = await getGeneralTrendsData(target.id);
    const hasAny =
      data.weightPoints.length +
        data.bpPoints.length +
        data.glucosePoints.length +
        data.heartRatePoints.length +
        data.temperaturePoints.length +
        data.spo2Points.length +
        data.sleepPoints.length >
      0;
    return (
      <>
        {hint}
        {!hasAny && (
          <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
            还没有可绘制的数据。在
            <Link href="/" className="mx-1 text-primary underline-offset-2 hover:underline">
              首页
            </Link>
            进入今日记录，填写体重、血压、血糖、心率、体温、血氧或睡眠后，这里会自动生成趋势图。
          </p>
        )}
        <GeneralTrendsCharts data={data} />
        <p className="text-center text-xs text-muted-foreground">
          血压警戒线为 140/90 mmHg；所有参考范围仅作提示，不构成医疗建议，异常请及时咨询医生。
        </p>
      </>
    );
  }

  const pregnancy = await getMemberPregnancySafe(target);
  if (!pregnancy) {
    return (
      <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
        成员「{target.name}」尚未建立孕期档案，暂无趋势数据。
      </p>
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
          <Link href="/" className="mx-1 text-primary underline-offset-2 hover:underline">
            每日记录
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
