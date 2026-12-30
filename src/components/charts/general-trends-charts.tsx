"use client";

import {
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
import type { GeneralTrendsData } from "@/lib/agg";
import type { GeneralMetricKey } from "@/lib/metrics";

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

const QUALITY_NAME: Record<number, string> = { 1: "差", 2: "一般", 3: "好" };

export function GeneralTrendsCharts({
  data,
  enabledMetrics,
}: {
  data: GeneralTrendsData;
  enabledMetrics: readonly GeneralMetricKey[];
}) {
  const {
    weightPoints,
    bpPoints,
    glucosePoints,
    heartRatePoints,
    temperaturePoints,
    spo2Points,
    sleepPoints,
  } = data;
  const has = (k: GeneralMetricKey) => enabledMetrics.includes(k);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {has("weight") && (
      <ChartBox title="体重 (kg)" desc="按日期记录体重变化">
        {weightPoints.length === 0 ? (
          <Empty text="暂无体重数据" />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={weightPoints} margin={{ top: 6, right: 12, left: -14, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="date" tickFormatter={fmtDate} tick={axisStyle} tickLine={false} />
              <YAxis domain={["auto", "auto"]} tick={axisStyle} tickLine={false} width={44} />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => `日期 ${l}`} />
              <Line
                type="monotone"
                dataKey="value"
                name="体重"
                stroke="#be123c"
                strokeWidth={2}
                dot={{ r: 2.5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </ChartBox>
      )}

      {has("bp") && (
      <ChartBox
        title="血压 (mmHg)"
        desc={`虚线为警戒值 ${BP_WARN_SYSTOLIC}/${BP_WARN_DIASTOLIC}，达到或超过请咨询医生`}
      >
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
      )}

      {has("glucose") && (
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
      )}

      {has("heartRate") && (
      <ChartBox title="心率 (次/分)" desc="静息或日常测量的心率">
        {heartRatePoints.length === 0 ? (
          <Empty text="暂无心率数据" />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={heartRatePoints} margin={{ top: 6, right: 12, left: -14, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="date" tickFormatter={fmtDate} tick={axisStyle} tickLine={false} />
              <YAxis domain={["auto", "auto"]} tick={axisStyle} tickLine={false} width={36} />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => `日期 ${l}`} />
              <Line
                type="monotone"
                dataKey="value"
                name="心率"
                stroke="#dc2626"
                strokeWidth={2}
                dot={{ r: 2.5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </ChartBox>
      )}

      {has("temperature") && (
      <ChartBox title="体温 (℃)" desc="日常体温记录">
        {temperaturePoints.length === 0 ? (
          <Empty text="暂无体温数据" />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={temperaturePoints} margin={{ top: 6, right: 12, left: -14, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="date" tickFormatter={fmtDate} tick={axisStyle} tickLine={false} />
              <YAxis domain={[35, 41]} tick={axisStyle} tickLine={false} width={36} />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => `日期 ${l}`} />
              <Line
                type="monotone"
                dataKey="value"
                name="体温"
                stroke="#d97706"
                strokeWidth={2}
                dot={{ r: 2.5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </ChartBox>
      )}

      {has("spo2") && (
      <ChartBox title="血氧饱和度 (%)" desc="指夹式血氧仪测量结果">
        {spo2Points.length === 0 ? (
          <Empty text="暂无血氧数据" />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={spo2Points} margin={{ top: 6, right: 12, left: -14, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="date" tickFormatter={fmtDate} tick={axisStyle} tickLine={false} />
              <YAxis domain={[85, 100]} tick={axisStyle} tickLine={false} width={36} />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => `日期 ${l}`} />
              <Line
                type="monotone"
                dataKey="value"
                name="血氧"
                stroke="#2563eb"
                strokeWidth={2}
                dot={{ r: 2.5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </ChartBox>
      )}

      {has("sleep") && (
      <ChartBox title="睡眠 (小时)" desc="每日睡眠时长，提示框内标注睡眠质量">
        {sleepPoints.length === 0 ? (
          <Empty text="暂无睡眠数据" />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={sleepPoints} margin={{ top: 6, right: 12, left: -14, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="date" tickFormatter={fmtDate} tick={axisStyle} tickLine={false} />
              <YAxis domain={[0, 12]} tick={axisStyle} tickLine={false} width={36} />
              <Tooltip
                contentStyle={tooltipStyle}
                labelFormatter={(l) => `日期 ${l}`}
                formatter={(value, name, item) => {
                  if (name === "睡眠时长") {
                    const q = (item?.payload as { quality?: number | null } | undefined)?.quality;
                    const qLabel = q != null ? `（质量：${QUALITY_NAME[q] ?? q}）` : "";
                    return [`${value ?? "—"} 小时${qLabel}`, name];
                  }
                  return [value, name];
                }}
              />
              <Line
                type="monotone"
                dataKey="hours"
                name="睡眠时长"
                stroke="#0d9488"
                strokeWidth={2}
                dot={{ r: 2.5 }}
                connectNulls
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </ChartBox>
      )}
    </div>
  );
}
