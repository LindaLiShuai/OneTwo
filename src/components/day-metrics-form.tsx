"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveDayMetrics } from "@/actions/day";
import { Chip } from "@/components/chip";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/field";
import {
  BP_WARN_DIASTOLIC,
  BP_WARN_SYSTOLIC,
  MOOD_LABELS,
  SLEEP_QUALITY_LABELS,
  SYMPTOM_LEVELS,
} from "@/lib/constants";
import { parseNumInput } from "@/lib/utils";
import type { DayMetricsInput } from "@/lib/action-types";

export interface DayMetricsStrings {
  weightKg: string;
  bpSystolic: string;
  bpDiastolic: string;
  glucoseFasting: string;
  glucosePostprandial: string;
  hcgMiuMl: string;
  progesteroneNgMl: string;
  fetalMovementCount: string;
  fetalMovementMinutes: string;
  mood: string;
  sleepHours: string;
  sleepQuality: string;
  nausea: string;
  fatigue: string;
  edema: string;
}

function NumField({
  label,
  unit,
  value,
  onChange,
  placeholder,
  step,
  inputMode = "decimal",
}: {
  label: string;
  unit?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  step?: string;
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
        step={step ?? "any"}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function LevelRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-1.5">
      <span className="text-sm">{label}</span>
      <div className="flex gap-1.5">
        {SYMPTOM_LEVELS.map((name, idx) => (
          <Chip
            key={idx}
            active={value === String(idx)}
            onClick={() => onChange(value === String(idx) ? "" : String(idx))}
          >
            {name}
          </Chip>
        ))}
      </div>
    </div>
  );
}

export function DayMetricsForm({
  date,
  initial,
  readOnly = false,
}: {
  date: string;
  initial: DayMetricsStrings;
  readOnly?: boolean;
}) {
  const [f, setF] = useState<DayMetricsStrings>(initial);
  const [pending, startTransition] = useTransition();

  const set = (key: keyof DayMetricsStrings) => (v: string) =>
    setF((prev) => ({ ...prev, [key]: v }));

  const sys = Number(f.bpSystolic);
  const dia = Number(f.bpDiastolic);
  const bpWarn =
    (f.bpSystolic !== "" && Number.isFinite(sys) && sys >= BP_WARN_SYSTOLIC) ||
    (f.bpDiastolic !== "" && Number.isFinite(dia) && dia >= BP_WARN_DIASTOLIC);

  function handleSave() {
    let input: DayMetricsInput;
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
        hcgMiuMl: parseNumInput(f.hcgMiuMl, "HCG", { min: 0, max: 1000000 }),
        progesteroneNgMl: parseNumInput(f.progesteroneNgMl, "孕酮", { min: 0, max: 500 }),
        fetalMovementCount: parseNumInput(f.fetalMovementCount, "胎动次数", {
          min: 0,
          max: 999,
          int: true,
        }),
        fetalMovementMinutes: parseNumInput(f.fetalMovementMinutes, "胎动记录时长", {
          min: 0,
          max: 1440,
          int: true,
        }),
        mood: f.mood === "" ? null : Number(f.mood),
        sleepHours: parseNumInput(f.sleepHours, "睡眠时长", { min: 0, max: 24 }),
        sleepQuality: f.sleepQuality === "" ? null : Number(f.sleepQuality),
        nausea: f.nausea === "" ? null : Number(f.nausea),
        fatigue: f.fatigue === "" ? null : Number(f.fatigue),
        edema: f.edema === "" ? null : Number(f.edema),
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
      const res = await saveDayMetrics(date, input);
      if (res.ok) toast.success(res.message ?? "已保存");
      else toast.error(res.error);
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>身体指标</CardTitle>
        <CardDescription>只填今天测过的项即可，未测的留空</CardDescription>
      </CardHeader>
      <CardContent>
        <fieldset disabled={readOnly} className="min-w-0 space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <NumField label="体重" unit="kg" value={f.weightKg} onChange={set("weightKg")} placeholder="如 58.5" />
          <NumField
            label="收缩压"
            unit="mmHg"
            value={f.bpSystolic}
            onChange={set("bpSystolic")}
            placeholder="如 115"
            inputMode="numeric"
          />
          <NumField
            label="舒张压"
            unit="mmHg"
            value={f.bpDiastolic}
            onChange={set("bpDiastolic")}
            placeholder="如 75"
            inputMode="numeric"
          />
          <NumField
            label="空腹血糖"
            unit="mmol/L"
            value={f.glucoseFasting}
            onChange={set("glucoseFasting")}
            placeholder="如 4.8"
          />
          <NumField
            label="餐后血糖"
            unit="mmol/L"
            value={f.glucosePostprandial}
            onChange={set("glucosePostprandial")}
            placeholder="如 6.5"
          />
          <NumField
            label="睡眠时长"
            unit="小时"
            value={f.sleepHours}
            onChange={set("sleepHours")}
            placeholder="如 7.5"
          />
          <NumField
            label="胎动次数"
            unit="次"
            value={f.fetalMovementCount}
            onChange={set("fetalMovementCount")}
            placeholder="如 10"
            inputMode="numeric"
          />
          <NumField
            label="胎动记录时长"
            unit="分钟"
            value={f.fetalMovementMinutes}
            onChange={set("fetalMovementMinutes")}
            placeholder="如 60"
            inputMode="numeric"
          />
        </div>

        {bpWarn && (
          <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning-foreground">
            血压达到或超过 {BP_WARN_SYSTOLIC}/{BP_WARN_DIASTOLIC} mmHg，建议咨询医生。本工具仅作记录，不构成医疗建议。
          </p>
        )}

        <div className="space-y-2 rounded-lg border border-border/70 p-3">
          <div>
            <p className="text-sm font-medium">早孕抽血指标（可选）</p>
            <p className="text-xs text-muted-foreground">
              医院查血后填写，趋势图中会显示 HCG、孕酮的变化曲线
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <NumField
              label="HCG"
              unit="mIU/ml"
              value={f.hcgMiuMl}
              onChange={set("hcgMiuMl")}
              placeholder="如 40.91"
            />
            <NumField
              label="孕酮"
              unit="ng/ml"
              value={f.progesteroneNgMl}
              onChange={set("progesteroneNgMl")}
              placeholder="如 57.38"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm">心情</span>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(MOOD_LABELS).map(([v, label]) => (
                <Chip
                  key={v}
                  active={f.mood === v}
                  onClick={() => set("mood")(f.mood === v ? "" : v)}
                >
                  {label}
                </Chip>
              ))}
            </div>
          </div>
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
          <div className="divide-y divide-border/60 rounded-lg border border-border/70 px-3 py-1">
            <LevelRow label="恶心 / 孕吐" value={f.nausea} onChange={set("nausea")} />
            <LevelRow label="疲劳" value={f.fatigue} onChange={set("fatigue")} />
            <LevelRow label="水肿" value={f.edema} onChange={set("edema")} />
          </div>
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
