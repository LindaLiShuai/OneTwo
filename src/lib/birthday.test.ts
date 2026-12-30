import { describe, expect, it } from "vitest";
import {
  birthDateFromIdCard,
  birthdayFromIdCard,
  effectiveLunarBirthday,
  formatLunarLabel,
  getMemberBirthdayInfo,
  LUNAR_INCOMPLETE_ERROR,
  LUNAR_INVALID_ERROR,
  nextLunarBirthday,
  nextSolarBirthday,
  resolveBirthday,
  solarToLunar,
} from "./birthday";

const TODAY = "2026-12-30";

describe("birthDateFromIdCard / solarToLunar", () => {
  it("从身份证号解析出生日期并换算农历", () => {
    // 110101198406150011 → 1984-06-15，农历五月十六
    expect(birthDateFromIdCard("110101198406150011", TODAY)).toBe("1984-06-15");
    expect(solarToLunar("1984-06-15")).toEqual({ month: 5, day: 16, isLeap: false });
    expect(birthdayFromIdCard("110101198406150011", TODAY)).toEqual({
      birthDate: "1984-06-15",
      lunar: { month: 5, day: 16, isLeap: false },
    });
  });

  it("拒绝格式不完整、非法日历日期、未来日期与过早日期", () => {
    expect(birthDateFromIdCard("1101011984061500", TODAY)).toBeNull();
    expect(birthDateFromIdCard("11010119840230001X", TODAY)).toBeNull();
    expect(birthDateFromIdCard("110101202701010011", TODAY)).toBeNull();
    expect(birthDateFromIdCard("110101189912310011", TODAY)).toBeNull();
    expect(birthDateFromIdCard("", TODAY)).toBeNull();
  });

  it("识别农历闰月", () => {
    // 2025-07-30 为农历 2025 年闰六月初六
    expect(solarToLunar("2025-07-30")).toEqual({ month: 6, day: 6, isLeap: true });
    expect(solarToLunar("2025-07-02")).toEqual({ month: 6, day: 8, isLeap: false });
    expect(solarToLunar("not-a-date")).toBeNull();
  });
});

describe("formatLunarLabel", () => {
  it("格式化常见农历日期", () => {
    expect(formatLunarLabel(1, 1)).toBe("正月初一");
    expect(formatLunarLabel(6, 8, true)).toBe("闰六月初八");
    expect(formatLunarLabel(8, 15)).toBe("八月十五");
    expect(formatLunarLabel(11, 22)).toBe("冬月廿二");
    expect(formatLunarLabel(12, 23)).toBe("腊月廿三");
    expect(formatLunarLabel(12, 30)).toBe("腊月三十");
  });
});

describe("nextSolarBirthday", () => {
  it("今年已过则算到下一年，今天生日返回 0", () => {
    expect(nextSolarBirthday("1990-10-05", TODAY)).toEqual({ label: "10月5日", daysLeft: 279 });
    expect(nextSolarBirthday("1990-10-05", "2026-10-05")).toEqual({
      label: "10月5日",
      daysLeft: 0,
    });
    expect(nextSolarBirthday("1990-12-31", TODAY)).toEqual({ label: "12月31日", daysLeft: 1 });
  });

  it("2 月 29 日出生在平年按 2 月 28 日计算", () => {
    expect(nextSolarBirthday("2000-02-29", TODAY)).toEqual({ label: "2月29日", daysLeft: 60 });
    expect(nextSolarBirthday("2000-02-29", "2027-02-28")).toEqual({
      label: "2月29日",
      daysLeft: 0,
    });
    expect(nextSolarBirthday("2000-02-29", "2028-02-28")).toEqual({
      label: "2月29日",
      daysLeft: 1,
    });
  });
});

describe("nextLunarBirthday", () => {
  it("按农历年计算下一次生日；今天恰逢农历生日返回 0", () => {
    expect(nextLunarBirthday({ month: 8, day: 15, isLeap: false }, TODAY)).toEqual({
      label: "八月十五",
      daysLeft: 259,
    });
    // 2026-12-30 为农历 2026 年冬月廿二
    expect(nextLunarBirthday({ month: 11, day: 22, isLeap: false }, TODAY)).toEqual({
      label: "冬月廿二",
      daysLeft: 0,
    });
  });

  it("闰月出生：目标年有该闰月用闰月，没有则按同名平月", () => {
    // 2025 年有闰六月：2025 闰六月初八 = 2025-08-01
    expect(nextLunarBirthday({ month: 6, day: 8, isLeap: true }, "2025-07-01")).toEqual({
      label: "闰六月初八",
      daysLeft: 31,
    });
    // 2027 年无闰六月：按平年六月初八 = 2027-07-11
    expect(nextLunarBirthday({ month: 6, day: 8, isLeap: true }, TODAY)).toEqual({
      label: "闰六月初八",
      daysLeft: 193,
    });
  });

  it("小月没有三十：按廿九计算", () => {
    // 2026 年农历八月只有 29 天，八月廿九 = 2026-10-09
    expect(nextLunarBirthday({ month: 8, day: 30, isLeap: false }, "2026-08-01")).toEqual({
      label: "八月三十",
      daysLeft: 69,
    });
  });
});

describe("getMemberBirthdayInfo / effectiveLunarBirthday", () => {
  it("老数据未存农历时按阳历即时换算", () => {
    const source = { birthDate: "1984-06-15", lunarBirthMonth: null, lunarBirthDay: null };
    expect(effectiveLunarBirthday(source)).toEqual({ month: 5, day: 16, isLeap: false });
    const info = getMemberBirthdayInfo(source, TODAY);
    expect(info?.solar?.label).toBe("6月15日");
    expect(info?.lunar?.label).toBe("五月十六");
  });

  it("已存农历优先，可与阳历不一致", () => {
    const info = getMemberBirthdayInfo(
      { birthDate: "1990-10-05", lunarBirthMonth: 8, lunarBirthDay: 15, lunarBirthIsLeap: false },
      TODAY
    );
    expect(info).toEqual({
      solar: { label: "10月5日", daysLeft: 279 },
      lunar: { label: "八月十五", daysLeft: 259 },
    });
  });

  it("只填农历也可展示；完全没有生日返回 null", () => {
    const lunarOnly = getMemberBirthdayInfo(
      { birthDate: null, lunarBirthMonth: 1, lunarBirthDay: 1, lunarBirthIsLeap: false },
      TODAY
    );
    expect(lunarOnly?.solar).toBeNull();
    expect(lunarOnly?.lunar?.label).toBe("正月初一");
    expect(lunarOnly?.lunar?.daysLeft).toBe(38);
    expect(
      getMemberBirthdayInfo(
        { birthDate: null, lunarBirthMonth: null, lunarBirthDay: null, lunarBirthIsLeap: false },
        TODAY
      )
    ).toBeNull();
  });
});

describe("resolveBirthday", () => {
  it("只填阳历时自动换算农历", () => {
    expect(resolveBirthday({ birthDate: "1984-06-15" }, TODAY)).toEqual({
      ok: true,
      value: {
        birthDate: "1984-06-15",
        lunarBirthMonth: 5,
        lunarBirthDay: 16,
        lunarBirthIsLeap: false,
      },
    });
  });

  it("手动农历优先于阳历推导，不要求一致", () => {
    expect(
      resolveBirthday(
        { birthDate: "1990-10-05", lunarBirthMonth: "8", lunarBirthDay: "15", lunarBirthIsLeap: "" },
        TODAY
      )
    ).toEqual({
      ok: true,
      value: {
        birthDate: "1990-10-05",
        lunarBirthMonth: 8,
        lunarBirthDay: 15,
        lunarBirthIsLeap: false,
      },
    });
    expect(
      resolveBirthday(
        { birthDate: "1990-10-05", lunarBirthMonth: 6, lunarBirthDay: 8, lunarBirthIsLeap: true },
        TODAY
      )
    ).toEqual({
      ok: true,
      value: {
        birthDate: "1990-10-05",
        lunarBirthMonth: 6,
        lunarBirthDay: 8,
        lunarBirthIsLeap: true,
      },
    });
  });

  it("阳历与农历都未填时从身份证号自动回填", () => {
    expect(resolveBirthday({}, TODAY, "110101198406150011")).toEqual({
      ok: true,
      value: {
        birthDate: "1984-06-15",
        lunarBirthMonth: 5,
        lunarBirthDay: 16,
        lunarBirthIsLeap: false,
      },
    });
  });

  it("未填写生日返回空值", () => {
    expect(resolveBirthday({ birthDate: "", lunarBirthMonth: "", lunarBirthDay: "" }, TODAY)).toEqual({
      ok: true,
      value: { birthDate: null, lunarBirthMonth: null, lunarBirthDay: null, lunarBirthIsLeap: false },
    });
  });

  it("校验农历必填成对及取值范围，保留阳历现有校验", () => {
    expect(resolveBirthday({ lunarBirthMonth: "8" }, TODAY)).toEqual({
      ok: false,
      error: LUNAR_INCOMPLETE_ERROR,
    });
    expect(resolveBirthday({ lunarBirthMonth: "13", lunarBirthDay: "1" }, TODAY)).toEqual({
      ok: false,
      error: LUNAR_INVALID_ERROR,
    });
    expect(resolveBirthday({ lunarBirthMonth: "8", lunarBirthDay: "31" }, TODAY)).toEqual({
      ok: false,
      error: LUNAR_INVALID_ERROR,
    });
    const future = resolveBirthday({ birthDate: "2099-01-01" }, TODAY);
    expect(future.ok).toBe(false);
  });
});
