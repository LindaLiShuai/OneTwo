import type { FamilyModule, PermissionKey } from "./permissions";

export const GENERAL_METRIC_KEYS = [
  "weight",
  "bp",
  "glucose",
  "heartRate",
  "temperature",
  "spo2",
  "sleep",
  "medications",
] as const;

export type GeneralMetricKey = (typeof GENERAL_METRIC_KEYS)[number];

export interface GeneralMetricDef {
  key: GeneralMetricKey;
  label: string;
  /** 趋势图等简短标题 */
  shortLabel: string;
  description: string;
  /** 该项归属的权限 key */
  permission: "general_metrics" | "medications";
  /** 是否绘制趋势图（用药记录无趋势图） */
  trend: boolean;
}

export const GENERAL_METRICS: readonly GeneralMetricDef[] = [
  {
    key: "weight",
    label: "体重",
    shortLabel: "体重",
    description: "每天称重，记录体重变化（kg）",
    permission: "general_metrics",
    trend: true,
  },
  {
    key: "bp",
    label: "血压",
    shortLabel: "血压",
    description: "收缩压 / 舒张压（mmHg）",
    permission: "general_metrics",
    trend: true,
  },
  {
    key: "glucose",
    label: "血糖",
    shortLabel: "血糖",
    description: "空腹与餐后血糖（mmol/L）",
    permission: "general_metrics",
    trend: true,
  },
  {
    key: "heartRate",
    label: "心率",
    shortLabel: "心率",
    description: "静息或日常测量的心率（次/分）",
    permission: "general_metrics",
    trend: true,
  },
  {
    key: "temperature",
    label: "体温",
    shortLabel: "体温",
    description: "日常体温（℃）",
    permission: "general_metrics",
    trend: true,
  },
  {
    key: "spo2",
    label: "血氧",
    shortLabel: "血氧",
    description: "指夹式血氧仪测量的血氧饱和度（%）",
    permission: "general_metrics",
    trend: true,
  },
  {
    key: "sleep",
    label: "睡眠",
    shortLabel: "睡眠",
    description: "每日睡眠时长与睡眠质量",
    permission: "general_metrics",
    trend: true,
  },
  {
    key: "medications",
    label: "用药记录",
    shortLabel: "用药",
    description: "药品名称、剂量与服用时间",
    permission: "medications",
    trend: false,
  },
] as const;

export const DEFAULT_ALL_GENERAL_METRICS: GeneralMetricKey[] = [...GENERAL_METRIC_KEYS];

const METRIC_KEY_SET = new Set<string>(GENERAL_METRIC_KEYS);

/** 过滤非法值、去重并按固定顺序排列 */
export function normalizeEnabledMetrics(raw: unknown): GeneralMetricKey[] {
  const list = Array.isArray(raw) ? raw : [];
  const picked = new Set<string>();
  for (const v of list) {
    if (typeof v === "string" && METRIC_KEY_SET.has(v)) picked.add(v);
  }
  return GENERAL_METRIC_KEYS.filter((k) => picked.has(k));
}

export function getEnabledMetrics(member: {
  enabledMetrics?: readonly string[] | null;
}): GeneralMetricKey[] {
  return normalizeEnabledMetrics(member.enabledMetrics);
}

export function isGeneralConfigured(member: {
  module?: string;
  enabledMetrics?: readonly string[] | null;
}): boolean {
  if (member.module != null && member.module !== "general") return false;
  return getEnabledMetrics(member).length > 0;
}

export function metricLabel(key: GeneralMetricKey): string {
  return GENERAL_METRICS.find((m) => m.key === key)?.label ?? key;
}

export function enabledMetricLabels(metrics: readonly GeneralMetricKey[]): string[] {
  return metrics.map(metricLabel);
}

/** 卡片/概览展示的状态：孕期 / 常规 / 未设置 */
export function recordStatusLabel(member: {
  module: string;
  enabledMetrics?: readonly string[] | null;
}): string {
  if (member.module === "pregnancy") return "孕期";
  return getEnabledMetrics(member).length > 0 ? "常规" : "未设置";
}

/** 常规模块按已启用项目推导出的可授权权限项 */
export function generalEnabledPermissions(
  metrics: readonly GeneralMetricKey[]
): PermissionKey[] {
  const out: PermissionKey[] = [];
  if (metrics.some((k) => k !== "medications")) out.push("general_metrics");
  if (metrics.includes("medications")) out.push("medications");
  return out;
}

export function hasTrendMetrics(metrics: readonly GeneralMetricKey[]): boolean {
  return metrics.some((k) => GENERAL_METRICS.find((m) => m.key === k)?.trend);
}

export interface GeneralRecordLike {
  weightKg?: number | null;
  bpSystolic?: number | null;
  bpDiastolic?: number | null;
  glucoseFasting?: number | null;
  glucosePostprandial?: number | null;
  heartRate?: number | null;
  temperatureC?: number | null;
  spo2?: number | null;
  sleepHours?: number | null;
  sleepQuality?: number | null;
  notes?: string | null;
}

/** 记录中是否包含任一已启用项目（或备注）的内容 */
export function hasEnabledGeneralContent(
  r: GeneralRecordLike | null | undefined,
  metrics: readonly GeneralMetricKey[]
): boolean {
  if (!r) return false;
  const has = (k: GeneralMetricKey) => metrics.includes(k);
  if (has("weight") && r.weightKg != null) return true;
  if (has("bp") && (r.bpSystolic != null || r.bpDiastolic != null)) return true;
  if (
    has("glucose") &&
    (r.glucoseFasting != null || r.glucosePostprandial != null)
  ) {
    return true;
  }
  if (has("heartRate") && r.heartRate != null) return true;
  if (has("temperature") && r.temperatureC != null) return true;
  if (has("spo2") && r.spo2 != null) return true;
  if (has("sleep") && (r.sleepHours != null || r.sleepQuality != null)) return true;
  return (r.notes ?? "").trim() !== "";
}

export function recordModuleLabel(module: FamilyModule): string {
  return module === "pregnancy" ? "孕期手记" : "常规记录";
}
