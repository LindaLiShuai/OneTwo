import { describe, expect, it } from "vitest";
import {
  calcEdd,
  gestAgeAt,
  lmpFromEdd,
  monthOfWeek,
  monthRange,
  trimesterOfMonth,
  weekOfDate,
  weekRange,
} from "./gestation";
import { addDays, diffDays, isValidDateStr } from "./dates";

const LMP = "2026-07-01";

describe("gestation", () => {
  it("预产期 = LMP + 280 天，且可反推", () => {
    const edd = calcEdd(LMP);
    expect(diffDays(edd, LMP)).toBe(280);
    expect(lmpFromEdd(edd)).toBe(LMP);
  });

  it("LMP 当天为孕0周+0天", () => {
    const a = gestAgeAt(LMP, LMP);
    expect(a).toMatchObject({ days: 0, week: 0, day: 0, label: "孕0周" });
  });

  it("孕23周+4天：第 7*23+4 天", () => {
    const d = addDays(LMP, 23 * 7 + 4);
    const a = gestAgeAt(LMP, d);
    expect(a).toMatchObject({ week: 23, day: 4, label: "孕23周+4天" });
  });

  it("LMP 之前为孕前", () => {
    expect(gestAgeAt(LMP, addDays(LMP, -1)).label).toBe("孕前");
  });

  it("孕周边界：跨周正确", () => {
    expect(weekOfDate(LMP, addDays(LMP, 6))).toBe(0);
    expect(weekOfDate(LMP, addDays(LMP, 7))).toBe(1);
    const r = weekRange(LMP, 23);
    expect(r.start).toBe(addDays(LMP, 161));
    expect(diffDays(r.end, r.start)).toBe(6);
  });

  it("孕月 = 4 周，1-10 月覆盖 0-39 周，超出归入第 10 月", () => {
    expect(monthOfWeek(0)).toBe(1);
    expect(monthOfWeek(3)).toBe(1);
    expect(monthOfWeek(4)).toBe(2);
    expect(monthOfWeek(39)).toBe(10);
    expect(monthOfWeek(40)).toBe(10);
    const m4 = monthRange(LMP, 4);
    expect(m4.weekStart).toBe(12);
    expect(m4.weekEnd).toBe(15);
    expect(diffDays(m4.end, m4.start)).toBe(27);
  });

  it("孕三期：1-3 月早期，4-7 月中期，8-10 月晚期", () => {
    expect(trimesterOfMonth(1)).toBe(1);
    expect(trimesterOfMonth(3)).toBe(1);
    expect(trimesterOfMonth(4)).toBe(2);
    expect(trimesterOfMonth(7)).toBe(2);
    expect(trimesterOfMonth(8)).toBe(3);
    expect(trimesterOfMonth(10)).toBe(3);
  });

  it("日期字符串校验", () => {
    expect(isValidDateStr("2026-12-28")).toBe(true);
    expect(isValidDateStr("2026-02-30")).toBe(false);
    expect(isValidDateStr("2026-2-3")).toBe(false);
  });
});
