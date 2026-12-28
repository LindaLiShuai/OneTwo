export const MEAL_TYPES = [
  { key: "breakfast", label: "早餐" },
  { key: "lunch", label: "午餐" },
  { key: "dinner", label: "晚餐" },
  { key: "snack", label: "加餐" },
] as const;

export type MealType = (typeof MEAL_TYPES)[number]["key"];

export const MEAL_TYPE_LABEL: Record<string, string> = Object.fromEntries(
  MEAL_TYPES.map((m) => [m.key, m.label])
);

export const MOOD_LABELS: Record<number, string> = {
  1: "很差",
  2: "较差",
  3: "一般",
  4: "不错",
  5: "很好",
};

export const SLEEP_QUALITY_LABELS: Record<number, string> = {
  1: "差",
  2: "一般",
  3: "好",
};

export const SYMPTOM_LEVELS = ["无", "轻度", "中度", "重度"] as const;

export const SAFETY_FLAG_LABELS: Record<string, { label: string; className: string }> = {
  safe: { label: "安全", className: "bg-success/10 text-success border-success/30" },
  caution: { label: "慎用", className: "bg-warning/15 text-warning-foreground border-warning/40" },
  avoid: { label: "避免", className: "bg-destructive/10 text-destructive border-destructive/30" },
};

export const NUTRIENTS = [
  { key: "folate", label: "叶酸" },
  { key: "iron", label: "铁" },
  { key: "calcium", label: "钙" },
  { key: "dha", label: "DHA" },
  { key: "protein", label: "优质蛋白" },
] as const;

export type NutrientKey = (typeof NUTRIENTS)[number]["key"];

export const NUTRIENT_LABEL: Record<string, string> = Object.fromEntries(
  NUTRIENTS.map((n) => [n.key, n.label])
);

export const CHECKUP_STATUS_LABELS: Record<string, string> = {
  pending: "未开始",
  scheduled: "已预约",
  done: "已完成",
  skipped: "已跳过",
};

export const FOOD_CATEGORIES = [
  "蔬菜",
  "水果",
  "肉禽蛋",
  "水产",
  "奶制品",
  "豆类坚果",
  "主食",
  "饮品其他",
] as const;

/** 血压警戒值（收缩压/舒张压 mmHg） */
export const BP_WARN_SYSTOLIC = 140;
export const BP_WARN_DIASTOLIC = 90;
