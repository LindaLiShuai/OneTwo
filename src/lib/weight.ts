/** 孕前 BMI 分档与增重参考（中国卫生行业标准 WS/T 801-2022） */

export interface WeightCategory {
  key: "under" | "normal" | "over" | "obese";
  label: string;
  totalMin: number; // 全孕期推荐增重下限 kg
  totalMax: number; // 全孕期推荐增重上限 kg
  earlyMax: number; // 孕早期（≤13周）推荐增重上限 kg（下限均为 0）
  weekMin: number; // 孕中晚期每周增重下限 kg
  weekMax: number; // 孕中晚期每周增重上限 kg
}

export const WEIGHT_CATEGORIES: WeightCategory[] = [
  { key: "under", label: "低体重", totalMin: 11, totalMax: 16, earlyMax: 2, weekMin: 0.37, weekMax: 0.56 },
  { key: "normal", label: "正常体重", totalMin: 8, totalMax: 14, earlyMax: 2, weekMin: 0.26, weekMax: 0.48 },
  { key: "over", label: "超重", totalMin: 7, totalMax: 11, earlyMax: 2, weekMin: 0.22, weekMax: 0.37 },
  { key: "obese", label: "肥胖", totalMin: 5, totalMax: 9, earlyMax: 2, weekMin: 0.15, weekMax: 0.3 },
];

export function bmiOf(weightKg: number, heightCm: number): number | null {
  if (!(weightKg > 0) || !(heightCm > 0)) return null;
  const h = heightCm / 100;
  return Math.round((weightKg / (h * h)) * 10) / 10;
}

export function categoryOfBmi(bmi: number): WeightCategory {
  if (bmi < 18.5) return WEIGHT_CATEGORIES[0];
  if (bmi < 24) return WEIGHT_CATEGORIES[1];
  if (bmi < 28) return WEIGHT_CATEGORIES[2];
  return WEIGHT_CATEGORIES[3];
}

/**
 * 某孕周时累计增重的推荐区间（kg，相对孕前体重）。
 * 简化处理：孕早期线性到 2kg，之后线性收敛到足月总增重区间。
 */
export function weightGainBand(cat: WeightCategory, week: number): { low: number; high: number } {
  const w = Math.max(0, week);
  if (w <= 13) {
    return { low: 0, high: Math.round(cat.earlyMax * Math.min(1, w / 13) * 10) / 10 };
  }
  const t = Math.min(1, (w - 13) / 27);
  return {
    low: Math.round(cat.totalMin * t * 10) / 10,
    high: Math.round((cat.earlyMax + (cat.totalMax - cat.earlyMax) * t) * 10) / 10,
  };
}
