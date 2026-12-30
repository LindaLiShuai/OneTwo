export const LUNAR_MONTH_NAMES = [
  "正月",
  "二月",
  "三月",
  "四月",
  "五月",
  "六月",
  "七月",
  "八月",
  "九月",
  "十月",
  "冬月",
  "腊月",
] as const;

export const LUNAR_DAY_NAMES = [
  "初一",
  "初二",
  "初三",
  "初四",
  "初五",
  "初六",
  "初七",
  "初八",
  "初九",
  "初十",
  "十一",
  "十二",
  "十三",
  "十四",
  "十五",
  "十六",
  "十七",
  "十八",
  "十九",
  "二十",
  "廿一",
  "廿二",
  "廿三",
  "廿四",
  "廿五",
  "廿六",
  "廿七",
  "廿八",
  "廿九",
  "三十",
] as const;

export interface LunarBirthdayParts {
  /** 农历月份 1–12（闰月时仍为对应的月份数字） */
  month: number;
  /** 农历日期 1–30 */
  day: number;
  /** 是否为闰月 */
  isLeap: boolean;
}

export function isValidLunarBirthday(month: number, day: number): boolean {
  return (
    Number.isInteger(month) &&
    month >= 1 &&
    month <= 12 &&
    Number.isInteger(day) &&
    day >= 1 &&
    day <= 30
  );
}

/** 如 正月初五 / 闰六月初八 / 腊月廿三 */
export function formatLunarLabel(month: number, day: number, isLeap = false): string {
  const m = LUNAR_MONTH_NAMES[month - 1] ?? `${month}月`;
  const d = LUNAR_DAY_NAMES[day - 1] ?? `${day}日`;
  return `${isLeap ? "闰" : ""}${m}${d}`;
}
