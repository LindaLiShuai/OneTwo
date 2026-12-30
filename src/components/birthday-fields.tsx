"use client";

import { useCallback, useRef, useState } from "react";
import { Input, Label, Select } from "@/components/ui/field";
import { isValidDateStr } from "@/lib/dates";
import { LUNAR_DAY_NAMES, LUNAR_MONTH_NAMES } from "@/lib/lunar-labels";
import { cn } from "@/lib/utils";

export interface BirthdayFieldState {
  birthDate: string;
  /** "" 或 "1".."12" */
  lunarMonth: string;
  /** "" 或 "1".."30" */
  lunarDay: string;
  lunarLeap: boolean;
}

export function birthdayPayload(fields: BirthdayFieldState) {
  return {
    birthDate: fields.birthDate,
    lunarBirthMonth: fields.lunarMonth ? Number(fields.lunarMonth) : null,
    lunarBirthDay: fields.lunarDay ? Number(fields.lunarDay) : null,
    lunarBirthIsLeap: fields.lunarLeap,
  };
}

/** 阳历/农历生日表单状态：阳历变化自动重算农历，农历可单独手动改写；身份证号可自动回填两者 */
export function useBirthdayFields(initial: BirthdayFieldState, today: string) {
  const [fields, setFields] = useState<BirthdayFieldState>(initial);
  const seqRef = useRef(0);

  const setBirthDate = useCallback((value: string) => {
    const seq = ++seqRef.current;
    setFields((prev) => ({ ...prev, birthDate: value }));
    if (!isValidDateStr(value)) return;
    void import("@/lib/birthday")
      .then(({ solarToLunar }) => {
        if (seq !== seqRef.current) return;
        const lunar = solarToLunar(value);
        if (!lunar) return;
        setFields((prev) => ({
          ...prev,
          lunarMonth: String(lunar.month),
          lunarDay: String(lunar.day),
          lunarLeap: lunar.isLeap,
        }));
      })
      .catch(() => {});
  }, []);

  const applyIdCard = useCallback(
    (raw: string) => {
      const seq = ++seqRef.current;
      void import("@/lib/birthday")
        .then(({ birthDateFromIdCard, solarToLunar }) => {
          if (seq !== seqRef.current) return;
          const date = birthDateFromIdCard(raw, today);
          if (!date) return;
          const lunar = solarToLunar(date);
          setFields((prev) => ({
            ...prev,
            birthDate: date,
            ...(lunar
              ? {
                  lunarMonth: String(lunar.month),
                  lunarDay: String(lunar.day),
                  lunarLeap: lunar.isLeap,
                }
              : {}),
          }));
        })
        .catch(() => {});
    },
    [today]
  );

  const setLunarMonth = useCallback((value: string) => {
    seqRef.current++;
    setFields((prev) => ({ ...prev, lunarMonth: value }));
  }, []);

  const setLunarDay = useCallback((value: string) => {
    seqRef.current++;
    setFields((prev) => ({ ...prev, lunarDay: value }));
  }, []);

  const setLunarLeap = useCallback((value: boolean) => {
    seqRef.current++;
    setFields((prev) => ({ ...prev, lunarLeap: value }));
  }, []);

  return {
    fields,
    setBirthDate,
    applyIdCard,
    setLunarMonth,
    setLunarDay,
    setLunarLeap,
  };
}

export function isLunarBirthdayIncomplete(fields: BirthdayFieldState): boolean {
  return (fields.lunarMonth === "") !== (fields.lunarDay === "");
}

export function BirthdayFieldset({
  idPrefix,
  today,
  fields,
  onBirthDateChange,
  onLunarMonthChange,
  onLunarDayChange,
  onLunarLeapChange,
  disabled,
  hint = "修改阳历会自动重算农历；农历可单独修改，保存时以表单内容为准",
  className,
}: {
  idPrefix: string;
  today: string;
  fields: BirthdayFieldState;
  onBirthDateChange: (v: string) => void;
  onLunarMonthChange: (v: string) => void;
  onLunarDayChange: (v: string) => void;
  onLunarLeapChange: (v: boolean) => void;
  disabled?: boolean;
  hint?: string;
  className?: string;
}) {
  const lunarEmpty = fields.lunarMonth === "" && fields.lunarDay === "";
  return (
    <div
      className={cn(
        "space-y-2 rounded-lg border border-border/70 bg-muted/30 p-3 sm:col-span-2",
        className
      )}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-birth`}>阳历生日</Label>
          <Input
            id={`${idPrefix}-birth`}
            name="birthDate"
            type="date"
            min="1900-01-01"
            max={today}
            disabled={disabled}
            value={fields.birthDate}
            onChange={(e) => onBirthDateChange(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-lunar-month`}>农历生日（月）</Label>
          <Select
            id={`${idPrefix}-lunar-month`}
            name="lunarBirthMonth"
            disabled={disabled}
            value={fields.lunarMonth}
            onChange={(e) => onLunarMonthChange(e.target.value)}
          >
            <option value="">未填写</option>
            {LUNAR_MONTH_NAMES.map((label, i) => (
              <option key={label} value={i + 1}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-lunar-day`}>农历生日（日）</Label>
          <Select
            id={`${idPrefix}-lunar-day`}
            name="lunarBirthDay"
            disabled={disabled}
            value={fields.lunarDay}
            onChange={(e) => onLunarDayChange(e.target.value)}
          >
            <option value="">未填写</option>
            {LUNAR_DAY_NAMES.map((label, i) => (
              <option key={label} value={i + 1}>
                {label}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
          <input
            type="checkbox"
            name="lunarBirthIsLeap"
            value="true"
            className="accent-primary"
            checked={fields.lunarLeap}
            disabled={disabled || lunarEmpty}
            onChange={(e) => onLunarLeapChange(e.target.checked)}
          />
          闰月（如闰六月初八）
        </label>
        <span className="text-xs text-muted-foreground">{hint}</span>
      </div>
      {isLunarBirthdayIncomplete(fields) && (
        <p className="text-xs text-destructive">
          请完整选择农历生日的月份和日期，或同时清空
        </p>
      )}
    </div>
  );
}
