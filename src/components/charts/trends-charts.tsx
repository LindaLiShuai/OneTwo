"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BP_WARN_DIASTOLIC, BP_WARN_SYSTOLIC } from "@/lib/constants";
import type { TrendsData } from "@/lib/agg";

const fmtDate = (d: string) => d.slice(5).replace("-", "/");
const axisStyle = { fontSize: 11 };
const tooltipStyle = {
  borderRadius: 10,
  border: "1px solid var(--border)",
  fontSize: 12,
  background: "var(--card)",
};

function ChartBox({
  title,
  desc,
  children,
}: {
  title: string;
  desc?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
      <div className="mb-3">
        <h3 className="text-sm font-semibold">{title}</h3>
        {desc && <p className="mt-0.5 text-xs text-muted-foreground">{desc}</p>}
      </div>
      <div className="h-60 w-full">{children}</div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
      {text}
    </div>
  );
}

export function TrendsCharts({
  data,
}: {
  data: TrendsData;
}) {
  const { weightPoints, bpPoints, glucosePoints, fetalPoints, hcgPoints, progesteronePoints, profile } =
    data;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartBox title="HCG (mIU/ml)" desc="按日期记录医院抽血的 HCG / β-HCG 数值">
        {hcgPoints.length === 0 ? (
          <Empty text="暂无 HCG 数据" />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={hcgPoints} margin={{ top: 6, right: 12, left: -14, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="date" tickFormatter={fmtDate} tick={axisStyle} tickLine={false} />
              <YAxis domain={["auto", "auto"]} tick={axisStyle} tickLine={false} width={52} />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => `日期 ${l}`} />
              <Line
                type="monotone"
                dataKey="value"
                name="HCG"
                stroke="#7c3aed"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </ChartBox>

      <ChartBox title="孕酮 (ng/ml)" desc="按日期记录医院抽血的孕酮数值">
        {progesteronePoints.length === 0 ? (
          <Empty text="暂无孕酮数据" />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={progesteronePoints}
              margin={{ top: 6, right: 12, left: -14, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="date" tickFormatter={fmtDate} tick={axisStyle} tickLine={false} />
              <YAxis domain={["auto", "auto"]} tick={axisStyle} tickLine={false} width={36} />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => `日期 ${l}`} />
              <Line
                type="monotone"
                dataKey="value"
                name="孕酮"
                stroke="#0d9488"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </ChartBox>

      <ChartBox
        title="体重 (kg)"
        desc={
          profile
            ? `孕前 BMI ${profile.bmi}（${profile.categoryLabel}），虚线为推荐增重区间参考`
            : "在设置中填写身高与孕前体重后，可显示推荐增重区间"
        }
      >
        {weightPoints.length === 0 ? (
          <Empty text="暂无体重数据" />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={weightPoints} margin={{ top: 6, right: 12, left: -14, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="date" tickFormatter={fmtDate} tick={axisStyle} tickLine={false} />
              <YAxis domain={["auto", "auto"]} tick={axisStyle} tickLine={false} width={44} />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => `日期 ${l}`} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Line
                type="monotone"
                dataKey="weight"
                name="体重"
                stroke="#be123c"
                strokeWidth={2}
                dot={{ r: 2.5 }}
              />
              {weightPoints.some((p) => p.low != null) && (
                <Line
                  type="monotone"
                  dataKey="low"
                  name="推荐下限"
                  stroke="#94a3b8"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                  connectNulls
                />
              )}
              {weightPoints.some((p) => p.high != null) && (
                <Line
                  type="monotone"
                  dataKey="high"
                  name="推荐上限"
                  stroke="#94a3b8"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                  connectNulls
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        )}
      </ChartBox>

      <ChartBox title="血压 (mmHg)" desc={`虚线为警戒值 ${BP_WARN_SYSTOLIC}/${BP_WARN_DIASTOLIC}，达到或超过请咨询医生`}>
        {bpPoints.length === 0 ? (
          <Empty text="暂无血压数据" />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={bpPoints} margin={{ top: 6, right: 12, left: -14, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="date" tickFormatter={fmtDate} tick={axisStyle} tickLine={false} />
              <YAxis domain={[50, 160]} tick={axisStyle} tickLine={false} width={36} />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => `日期 ${l}`} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <ReferenceLine y={BP_WARN_SYSTOLIC} stroke="#dc2626" strokeDasharray="4 4" />
              <ReferenceLine y={BP_WARN_DIASTOLIC} stroke="#dc2626" strokeDasharray="4 4" />
              <Line type="monotone" dataKey="sys" name="收缩压" stroke="#be123c" strokeWidth={2} dot={{ r: 2.5 }} />
              <Line type="monotone" dataKey="dia" name="舒张压" stroke="#2563eb" strokeWidth={2} dot={{ r: 2.5 }} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </ChartBox>

      <ChartBox title="血糖 (mmol/L)" desc="空腹与餐后血糖记录">
        {glucosePoints.length === 0 ? (
          <Empty text="暂无血糖数据" />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={glucosePoints} margin={{ top: 6, right: 12, left: -14, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="date" tickFormatter={fmtDate} tick={axisStyle} tickLine={false} />
              <YAxis domain={["auto", "auto"]} tick={axisStyle} tickLine={false} width={36} />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => `日期 ${l}`} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Line
                type="monotone"
                dataKey="fasting"
                name="空腹"
                stroke="#be123c"
                strokeWidth={2}
                dot={{ r: 2.5 }}
                connectNulls
              />
              <Line
                type="monotone"
                dataKey="post"
                name="餐后"
                stroke="#d97706"
                strokeWidth={2}
                dot={{ r: 2.5 }}
                connectNulls
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </ChartBox>

      <ChartBox title="胎动 (次/天)" desc="孕 28 周起建议每日固定时间计数">
        {fetalPoints.length === 0 ? (
          <Empty text="暂无胎动数据" />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={fetalPoints} margin={{ top: 6, right: 12, left: -14, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="date" tickFormatter={fmtDate} tick={axisStyle} tickLine={false} />
              <YAxis allowDecimals={false} tick={axisStyle} tickLine={false} width={36} />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => `日期 ${l}`} />
              <Bar dataKey="count" name="胎动次数" fill="#e11d48" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </ChartBox>
    </div>
  );
}
