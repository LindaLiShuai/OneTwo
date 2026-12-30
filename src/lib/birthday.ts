import { Lunar, LunarMonth, LunarYear, Solar } from "lunar-typescript";
import { diffDays, isValidDateStr } from "./dates";
import { parseBirthDateInput, type ParseResult } from "./profile";
import {
  formatLunarLabel,
  isValidLunarBirthday,
  LUNAR_DAY_NAMES,
  LUNAR_MONTH_NAMES,
  type LunarBirthdayParts,
} from "./lunar-labels";

export {
  formatLunarLabel,
  isValidLunarBirthday,
  LUNAR_DAY_NAMES,
  LUNAR_MONTH_NAMES,
};
export type LunarBirthday = LunarBirthdayParts;

export interface BirthdayMoment {
  /** 阳历如 "10月5日"，农历如 "八月十五" */
  label: string;
  /** 距下一次生日的天数，0 表示今天生日 */
  daysLeft: number;
}

export interface MemberBirthdayInfo {
  solar: BirthdayMoment | null;
  lunar: BirthdayMoment | null;
}

export interface BirthdayFields {
  birthDate: string | null;
  lunarBirthMonth: number | null;
  lunarBirthDay: number | null;
  lunarBirthIsLeap: boolean;
}

export interface BirthdaySource {
  birthDate: string | null;
  lunarBirthMonth: number | null;
  lunarBirthDay: number | null;
  lunarBirthIsLeap?: boolean | null;
}

export interface BirthdayRawInput {
  birthDate?: unknown;
  lunarBirthMonth?: unknown;
  lunarBirthDay?: unknown;
  lunarBirthIsLeap?: unknown;
}

const IDCARD_BIRTH_RE = /^[1-9]\d{5}(19|20)\d{2}\d{2}\d{2}\d{3}[\dXx]$/;
const MIN_BIRTH_DATE = "1900-01-01";

export const LUNAR_INCOMPLETE_ERROR = "请完整选择农历生日的月份和日期";
export const LUNAR_INVALID_ERROR = "农历生日无效（月份 1–12，日期 1–30）";

const pad2 = (n: number) => String(n).padStart(2, "0");

/**
 * 从 18 位身份证号第 7–14 位解析出生日期（YYYY-MM-DD）。
 * 仅接受格式完整、真实日历日期、不晚于今天且不早于 1900-01-01 的号码。
 */
export function birthDateFromIdCard(rawIdCard: string, today: string): string | null {
  const s = (rawIdCard ?? "").trim();
  if (!IDCARD_BIRTH_RE.test(s)) return null;
  const y = Number(s.slice(6, 10));
  const m = Number(s.slice(10, 12));
  const d = Number(s.slice(12, 14));
  const date = `${y}-${pad2(m)}-${pad2(d)}`;
  if (!isValidDateStr(date)) return null;
  if (date > today || date < MIN_BIRTH_DATE) return null;
  return date;
}

/** 阳历转农历（闰月时 isLeap 为 true，month 仍为 1–12） */
export function solarToLunar(birthDate: string): LunarBirthday | null {
  if (!isValidDateStr(birthDate)) return null;
  try {
    const [y, m, d] = birthDate.split("-").map(Number);
    const lunar = Solar.fromYmd(y, m, d).getLunar();
    const rawMonth = lunar.getMonth();
    const month = Math.abs(rawMonth);
    const day = lunar.getDay();
    if (!isValidLunarBirthday(month, day)) return null;
    return { month, day, isLeap: rawMonth < 0 };
  } catch {
    return null;
  }
}

/** 从身份证号同时得到阳历出生日期与对应农历生日 */
export function birthdayFromIdCard(
  rawIdCard: string,
  today: string
): { birthDate: string; lunar: LunarBirthday | null } | null {
  const birthDate = birthDateFromIdCard(rawIdCard, today);
  if (!birthDate) return null;
  return { birthDate, lunar: solarToLunar(birthDate) };
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function solarOccurrence(year: number, month: number, day: number): string | null {
  // 2 月 29 日出生：平年按 2 月 28 日过生日
  const d = month === 2 && day === 29 && !isLeapYear(year) ? 28 : day;
  const date = `${year}-${pad2(month)}-${pad2(d)}`;
  return isValidDateStr(date) ? date : null;
}

export function nextSolarBirthday(birthDate: string, today: string): BirthdayMoment | null {
  if (!isValidDateStr(birthDate) || !isValidDateStr(today)) return null;
  const [, month, day] = birthDate.split("-").map(Number);
  const startYear = Number(today.slice(0, 4));
  for (let year = startYear; year <= startYear + 8; year++) {
    const candidate = solarOccurrence(year, month, day);
    if (!candidate || candidate < today) continue;
    return { label: `${month}月${day}日`, daysLeft: diffDays(candidate, today) };
  }
  return null;
}

function lunarToSolarOccurrence(
  lunarYear: number,
  month: number,
  day: number,
  isLeap: boolean
): string | null {
  try {
    const leapMonth = LunarYear.fromYear(lunarYear).getLeapMonth();
    // 闰月出生：目标农历年没有该闰月时按同名平月计算
    const signedMonth = isLeap && leapMonth === month ? -month : month;
    const lunarMonth = LunarMonth.fromYm(lunarYear, signedMonth);
    if (!lunarMonth) return null;
    // 小月只有 29 天：三十按廿九计算
    const effectiveDay = Math.min(day, lunarMonth.getDayCount());
    const solar = Lunar.fromYmd(lunarYear, signedMonth, effectiveDay).getSolar();
    const date = `${solar.getYear()}-${pad2(solar.getMonth())}-${pad2(solar.getDay())}`;
    return isValidDateStr(date) ? date : null;
  } catch {
    return null;
  }
}

export function nextLunarBirthday(lunar: LunarBirthday, today: string): BirthdayMoment | null {
  if (!isValidLunarBirthday(lunar.month, lunar.day) || !isValidDateStr(today)) return null;
  const [y, m, d] = today.split("-").map(Number);
  let currentLunarYear: number;
  try {
    currentLunarYear = Solar.fromYmd(y, m, d).getLunar().getYear();
  } catch {
    return null;
  }
  const label = formatLunarLabel(lunar.month, lunar.day, lunar.isLeap);
  for (let lunarYear = currentLunarYear; lunarYear <= currentLunarYear + 4; lunarYear++) {
    const candidate = lunarToSolarOccurrence(lunarYear, lunar.month, lunar.day, lunar.isLeap);
    if (!candidate || candidate < today) continue;
    return { label, daysLeft: diffDays(candidate, today) };
  }
  return null;
}

/** 读取农历生日：已存农历优先；老数据未存农历时按阳历出生日期即时换算 */
export function effectiveLunarBirthday(source: BirthdaySource): LunarBirthday | null {
  if (
    source.lunarBirthMonth != null &&
    source.lunarBirthDay != null &&
    isValidLunarBirthday(source.lunarBirthMonth, source.lunarBirthDay)
  ) {
    return {
      month: source.lunarBirthMonth,
      day: source.lunarBirthDay,
      isLeap: !!source.lunarBirthIsLeap,
    };
  }
  return source.birthDate ? solarToLunar(source.birthDate) : null;
}

/** 家族树卡片背面使用的生日与倒计时信息；完全未填写生日时返回 null */
export function getMemberBirthdayInfo(
  source: BirthdaySource,
  today: string
): MemberBirthdayInfo | null {
  const solar = source.birthDate ? nextSolarBirthday(source.birthDate, today) : null;
  const lunarParts = effectiveLunarBirthday(source);
  const lunar = lunarParts ? nextLunarBirthday(lunarParts, today) : null;
  if (!solar && !lunar) return null;
  return { solar, lunar };
}

function toNullableInt(raw: unknown): number | null | "invalid" {
  if (raw == null) return null;
  if (typeof raw === "number") return Number.isInteger(raw) ? raw : "invalid";
  const s = String(raw).trim();
  if (s === "") return null;
  if (!/^\d+$/.test(s)) return "invalid";
  return Number(s);
}

function toBool(raw: unknown): boolean {
  if (typeof raw === "boolean") return raw;
  if (typeof raw === "string") {
    const s = raw.trim().toLowerCase();
    return s === "true" || s === "1" || s === "on";
  }
  return false;
}

/**
 * 表单/Action 共用的生日解析：
 * - 阳历与农历分别校验；手动提交的农历优先保留（不要求与阳历一致）；
 * - 只填阳历时自动换算农历；
 * - 表单未填生日但提供了身份证号时，从身份证号自动回填阳历与农历。
 */
export function resolveBirthday(
  raw: BirthdayRawInput,
  today: string,
  idcard?: string | null
): ParseResult<BirthdayFields> {
  const solarResult = parseBirthDateInput(raw.birthDate, today);
  if (!solarResult.ok) return { ok: false, error: solarResult.error };
  let birthDate = solarResult.value;

  const monthRaw = toNullableInt(raw.lunarBirthMonth);
  const dayRaw = toNullableInt(raw.lunarBirthDay);
  if (monthRaw === "invalid" || dayRaw === "invalid") {
    return { ok: false, error: LUNAR_INVALID_ERROR };
  }
  let lunar: LunarBirthday | null = null;
  if (monthRaw != null || dayRaw != null) {
    if (monthRaw == null || dayRaw == null) {
      return { ok: false, error: LUNAR_INCOMPLETE_ERROR };
    }
    if (!isValidLunarBirthday(monthRaw, dayRaw)) {
      return { ok: false, error: LUNAR_INVALID_ERROR };
    }
    lunar = { month: monthRaw, day: dayRaw, isLeap: toBool(raw.lunarBirthIsLeap) };
  }

  if (!birthDate && !lunar && idcard) {
    const derived = birthDateFromIdCard(idcard, today);
    if (derived) {
      birthDate = derived;
      lunar = solarToLunar(derived);
    }
  }
  if (birthDate && !lunar) lunar = solarToLunar(birthDate);

  return {
    ok: true,
    value: {
      birthDate,
      lunarBirthMonth: lunar?.month ?? null,
      lunarBirthDay: lunar?.day ?? null,
      lunarBirthIsLeap: lunar?.isLeap ?? false,
    },
  };
}
