import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { TrendsCharts } from "@/components/charts/trends-charts";
import { TrendsSkeleton } from "@/components/skeletons";
import { getTrendsData } from "@/lib/agg";
import { requireSession } from "@/lib/session";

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

      <p className="text-center text-xs text-muted-foreground">
        体重参考区间基于中国 WS/T 801-2022 与孕前 BMI，血压警戒线为 140/90 mmHg；所有参考范围仅作提示，不构成医疗建议，异常请及时咨询医生。
      </p>
    </div>
  );
}

async function TrendsContent() {
  const { pregnancy } = await requireSession();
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
    </>
  );
}
