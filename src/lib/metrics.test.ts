import { describe, expect, it } from "vitest";
import { DEFAULT_ALL_GENERAL_METRICS, GENERAL_METRIC_KEYS, getEnabledMetrics, hasEnabledGeneralContent, hasTrendMetrics, isGeneralConfigured, generalEnabledPermissions, normalizeEnabledMetrics, recordStatusLabel } from "./metrics";

describe("general metrics definitions", () => {
  it("包含 8 个记录项目且默认全选列表一致", () => {
    expect(GENERAL_METRIC_KEYS).toHaveLength(8);
    expect([...GENERAL_METRIC_KEYS]).toEqual([
      "weight",
      "bp",
      "glucose",
      "heartRate",
      "temperature",
      "spo2",
      "sleep",
      "medications",
    ]);
    expect(DEFAULT_ALL_GENERAL_METRICS).toEqual([...GENERAL_METRIC_KEYS]);
  });

  it("normalizeEnabledMetrics 过滤非法值、去重并保持固定顺序", () => {
    expect(normalizeEnabledMetrics(["medications", "weight", "weight", "bad", 1])).toEqual([
      "weight",
      "medications",
    ]);
    expect(normalizeEnabledMetrics(null)).toEqual([]);
    expect(normalizeEnabledMetrics("weight")).toEqual([]);
  });

  it("未配置的常规成员为空数组，孕期成员无常规配置概念", () => {
    expect(getEnabledMetrics({ enabledMetrics: [] })).toEqual([]);
    expect(isGeneralConfigured({ module: "general", enabledMetrics: [] })).toBe(false);
    expect(isGeneralConfigured({ module: "general", enabledMetrics: ["weight"] })).toBe(true);
    expect(isGeneralConfigured({ module: "pregnancy", enabledMetrics: ["weight"] })).toBe(false);
  });

  it("状态标签：孕期 / 常规 / 未设置", () => {
    expect(recordStatusLabel({ module: "pregnancy", enabledMetrics: [] })).toBe("孕期");
    expect(recordStatusLabel({ module: "general", enabledMetrics: ["weight"] })).toBe("常规");
    expect(recordStatusLabel({ module: "general", enabledMetrics: [] })).toBe("未设置");
  });

  it("权限项随启用项目推导：仅启用用药时无常规指标权限", () => {
    expect(generalEnabledPermissions(["weight", "medications"])).toEqual([
      "general_metrics",
      "medications",
    ]);
    expect(generalEnabledPermissions(["medications"])).toEqual(["medications"]);
    expect(generalEnabledPermissions(["weight", "bp"])).toEqual(["general_metrics"]);
    expect(generalEnabledPermissions([])).toEqual([]);
    expect(hasTrendMetrics(["medications"])).toBe(false);
    expect(hasTrendMetrics(["weight", "medications"])).toBe(true);
  });

  it("只把已启用项目的历史内容视为记录", () => {
    const rec = {
      weightKg: 65,
      bpSystolic: 120,
      bpDiastolic: 80,
      notes: "",
    };
    expect(hasEnabledGeneralContent(rec, ["weight"])).toBe(true);
    expect(hasEnabledGeneralContent(rec, ["heartRate"])).toBe(false);
    expect(hasEnabledGeneralContent({ ...rec, notes: "头晕" }, ["heartRate"])).toBe(true);
    expect(hasEnabledGeneralContent(null, ["weight"])).toBe(false);
  });
});
