"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveGeneralMetrics } from "@/actions/general";
import { Chip } from "@/components/chip";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/field";
import { BP_WARN_DIASTOLIC, BP_WARN_SYSTOLIC, SLEEP_QUALITY_LABELS } from "@/lib/constants";
import { parseNumInput } from "@/lib/utils";
import type { GeneralMetricsInput } from "@/lib/action-types";

export interface GeneralMetricsStrings {
  weightKg: string;
  bpSystolic: string;
  bpDiastolic: string;
  glucoseFasting: string;
  glucosePostprandial: string;
  heartRate: string;
  temperatureC: string;
  spo2: string;
  sleepHours: string;
  sleepQuality: string;
  notes: string;
}

function NumField({
  label,
  unit,
  value,
  onChange,
  placeholder,
  inputMode = "decimal",
}: {
  label: string;
  unit?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  inputMode?: "decimal" | "numeric";
}) {
  return (
    <div className="space-y-1">
      <Label>
        {label}
        {unit && <span className="ml-1 font-normal text-muted-foreground/80">({unit})</span>}
      </Label>
      <Input
        type="number"
        inputMode={inputMode}
        step="any"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

export function GeneralMetricsForm({
  date,
  initial,
  readOnly = false,
}: {
  date: string;
  initial: GeneralMetricsStrings;
  readOnly?: boolean;
}) {
  const [f, setF] = useState<GeneralMetricsStrings>(initial);
  const [pending, startTransition] = useTransition();

  const set = (key: keyof GeneralMetricsStrings) => (v: string) =>
    setF((prev) => ({ ...prev, [key]: v }));

  const sys = Number(f.bpSystolic);
  const dia = Number(f.bpDiastolic);
  const bpWarn =
    (f.bpSystolic !== "" && Number.isFinite(sys) && sys >= BP_WARN_SYSTOLIC) ||
    (f.bpDiastolic !== "" && Number.isFinite(dia) && dia >= BP_WARN_DIASTOLIC);

  function handleSave() {
    let input: GeneralMetricsInput;
    try {
      input = {
        weightKg: parseNumInput(f.weightKg, "体重", { min: 20, max: 250 }),
        bpSystolic: parseNumInput(f.bpSystolic, "收缩压", { min: 50, max: 260, int: true }),
        bpDiastolic: parseNumInput(f.bpDiastolic, "舒张压", { min: 30, max: 180, int: true }),
        glucoseFasting: parseNumInput(f.glucoseFasting, "空腹血糖", { min: 0.5, max: 40 }),
        glucosePostprandial: parseNumInput(f.glucosePostprandial, "餐后血糖", {
          min: 0.5,
          max: 40,
        }),
        heartRate: parseNumInput(f.heartRate, "心率", { min: 30, max: 220, int: true }),
        temperatureC: parseNumInput(f.temperatureC, "体温", { min: 34, max: 43 }),
        spo2: parseNumInput(f.spo2, "血氧饱和度", { min: 50, max: 100, int: true }),
        sleepHours: parseNumInput(f.sleepHours, "睡眠时长", { min: 0, max: 24 }),
        sleepQuality: f.sleepQuality === "" ? null : Number(f.sleepQuality),
        notes: f.notes,
      };
      if (
        input.bpSystolic != null &&
        input.bpDiastolic != null &&
        input.bpSystolic <= input.bpDiastolic
      ) {
        throw new Error("收缩压应高于舒张压");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "输入有误");
      return;
    }
    startTransition(async () => {
      const res = await saveGeneralMetrics(date, input);
      if (res.ok) toast.success(res.message ?? "已保存");
      else toast.error(res.error);
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>身体指标</CardTitle>
        <CardDescription>只填当天测过的项即可，未测的留空</CardDescription>
      </CardHeader>
      <CardContent>
        <fieldset disabled={readOnly} className="min-w-0 space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <NumField label="体重" unit="kg" value={f.weightKg} onChange={set("weightKg")} placeholder="如 62.5" />
            <NumField
              label="收缩压"
              unit="mmHg"
              value={f.bpSystolic}
              onChange={set("bpSystolic")}
              placeholder="如 120"
              inputMode="numeric"
            />
            <NumField
              label="舒张压"
              unit="mmHg"
              value={f.bpDiastolic}
              onChange={set("bpDiastolic")}
              placeholder="如 80"
              inputMode="numeric"
            />
            <NumField
              label="空腹血糖"
              unit="mmol/L"
              value={f.glucoseFasting}
              onChange={set("glucoseFasting")}
              placeholder="如 5.2"
            />
            <NumField
              label="餐后血糖"
              unit="mmol/L"
              value={f.glucosePostprandial}
              onChange={set("glucosePostprandial")}
              placeholder="如 7.1"
            />
            <NumField
              label="心率"
              unit="次/分"
              value={f.heartRate}
              onChange={set("heartRate")}
              placeholder="如 72"
              inputMode="numeric"
            />
            <NumField
              label="体温"
              unit="℃"
              value={f.temperatureC}
              onChange={set("temperatureC")}
              placeholder="如 36.6"
            />
            <NumField
              label="血氧饱和度"
              unit="%"
              value={f.spo2}
              onChange={set("spo2")}
              placeholder="如 98"
              inputMode="numeric"
            />
            <NumField
              label="睡眠时长"
              unit="小时"
              value={f.sleepHours}
              onChange={set("sleepHours")}
              placeholder="如 7.5"
            />
          </div>

          {bpWarn && (
            <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning-foreground">
              血压达到或超过 {BP_WARN_SYSTOLIC}/{BP_WARN_DIASTOLIC} mmHg，建议咨询医生。本工具仅作记录，不构成医疗建议。
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm">睡眠质量</span>
            <div className="flex gap-1.5">
              {Object.entries(SLEEP_QUALITY_LABELS).map(([v, label]) => (
                <Chip
                  key={v}
                  active={f.sleepQuality === v}
                  onClick={() => set("sleepQuality")(f.sleepQuality === v ? "" : v)}
                >
                  {label}
                </Chip>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="general-notes">备注</Label>
            <Textarea
              id="general-notes"
              rows={3}
              maxLength={2000}
              value={f.notes}
              onChange={(e) => set("notes")(e.target.value)}
              placeholder="如：今天头晕、食欲不振，或测量时的特殊情况"
            />
          </div>
        </fieldset>

        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            {readOnly ? "仅可查看，没有该模块的编辑权限" : "数据仅用于个人记录与回顾"}
          </p>
          {!readOnly && (
            <Button onClick={handleSave} disabled={pending}>
              {pending ? "保存中…" : "保存指标"}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
