import { addDays, diffDays } from "./dates";

/** 足月妊娠 = 280 天 = 40 周，从末次月经（LMP）第一天算起 */
export const TOTAL_DAYS = 280;
export const MAX_WEEK = 42;
export const MONTHS = 10;

export function calcEdd(lmp: string): string {
  return addDays(lmp, TOTAL_DAYS);
}

/** 由预产期反推末次月经 */
export function lmpFromEdd(edd: string): string {
  return addDays(edd, -TOTAL_DAYS);
}

export interface GestAge {
  /** 相对 LMP 的天数，可为负（孕前） */
  days: number;
  /** 完整孕周数（0 起） */
  week: number;
  /** 周内天数 0-6 */
  day: number;
  label: string;
}

export function gestAgeAt(lmp: string, date: string): GestAge {
  const days = diffDays(date, lmp);
  const week = Math.floor(days / 7);
  const day = ((days % 7) + 7) % 7;
  let label: string;
  if (days < 0) label = "孕前";
  else if (week <= MAX_WEEK) label = day === 0 ? `孕${week}周` : `孕${week}周+${day}天`;
  else label = `孕${week}周+${day}天（已超过42周）`;
  return { days, week, day, label };
}

export function weekOfDate(lmp: string, date: string): number {
  return Math.floor(diffDays(date, lmp) / 7);
}

export interface Range {
  start: string;
  end: string;
}

/** 孕周 W 对应的日期区间：LMP + 7W 起共 7 天 */
export function weekRange(lmp: string, week: number): Range {
  const start = addDays(lmp, week * 7);
  return { start, end: addDays(start, 6) };
}

/** 孕月 M（1-10）对应的孕周与日期区间；每月 = 4 个孕周 = 28 天 */
export function monthRange(
  lmp: string,
  month: number
): Range & { weekStart: number; weekEnd: number } {
  const weekStart = (month - 1) * 4;
  const start = addDays(lmp, weekStart * 7);
  return {
    start,
    end: addDays(start, 27),
    weekStart,
    weekEnd: weekStart + 3,
  };
}

export function monthOfWeek(week: number): number {
  const m = Math.floor(week / 4) + 1;
  return Math.min(Math.max(m, 1), MONTHS);
}

export function monthOfDate(lmp: string, date: string): number {
  return monthOfWeek(weekOfDate(lmp, date));
}

export type Trimester = 1 | 2 | 3;

export function trimesterOfMonth(month: number): Trimester {
  if (month <= 3) return 1;
  if (month <= 7) return 2;
  return 3;
}

export function trimesterOfWeek(week: number): Trimester {
  return trimesterOfMonth(monthOfWeek(week));
}

export const TRIMESTER_NAMES: Record<Trimester, string> = {
  1: "孕早期",
  2: "孕中期",
  3: "孕晚期",
};

export function weeksOfMonth(month: number): number[] {
  const w0 = (month - 1) * 4;
  return [w0, w0 + 1, w0 + 2, w0 + 3];
}
