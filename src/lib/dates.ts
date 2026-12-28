const TZ = process.env.APP_TIMEZONE || "Asia/Shanghai";

/** 今天的日期字符串（YYYY-MM-DD），按 APP_TIMEZONE 时区计算 */
export function todayStr(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function isValidDateStr(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function toUTC(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(dateStr: string, days: number): string {
  return new Date(toUTC(dateStr) + days * 86400000).toISOString().slice(0, 10);
}

/** a - b 的天数差 */
export function diffDays(a: string, b: string): number {
  return Math.round((toUTC(a) - toUTC(b)) / 86400000);
}

const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

export function weekdayCn(dateStr: string): string {
  return WEEKDAYS[new Date(toUTC(dateStr)).getUTCDay()];
}

/** "12月28日" */
export function fmtCn(dateStr: string): string {
  const [, m, d] = dateStr.split("-").map(Number);
  return `${m}月${d}日`;
}

/** "2026年12月28日" */
export function fmtFullCn(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return `${y}年${m}月${d}日`;
}

/** "12月24日 – 12月30日" */
export function fmtRange(a: string, b: string): string {
  return `${fmtCn(a)} – ${fmtCn(b)}`;
}

/** [start, end] 闭区间内每一天 */
export function eachDay(start: string, end: string): string[] {
  const out: string[] = [];
  const n = diffDays(end, start);
  for (let i = 0; i <= n; i++) out.push(addDays(start, i));
  return out;
}
