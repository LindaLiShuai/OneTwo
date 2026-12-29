import { describe, expect, it } from "vitest";
import {
  FAMILY_MODULES,
  GENERATIONS,
  GENERATION_LABELS,
  MODULE_LABELS,
  PERMS,
  RELATIONS,
  isModulePermission,
  permsForModule,
} from "./permissions";

describe("permissions matrix", () => {
  it("每个模块都有中文标签", () => {
    for (const m of FAMILY_MODULES) {
      expect(MODULE_LABELS[m]).toBeTruthy();
    }
  });

  it("权限 key 全局唯一", () => {
    const keys = PERMS.map((p) => p.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("孕期模块权限集合", () => {
    expect(permsForModule("pregnancy").map((p) => p.key)).toEqual([
      "day_metrics",
      "day_notes",
      "meals",
      "checkups_record",
      "checkups_status",
      "summaries",
    ]);
  });

  it("常规模块权限集合（七项指标 + 用药记录）", () => {
    expect(permsForModule("general").map((p) => p.key)).toEqual([
      "general_metrics",
      "medications",
    ]);
  });

  it("模块归属校验：不能把别的模块的权限赋给当前模块", () => {
    expect(isModulePermission("pregnancy", "day_metrics")).toBe(true);
    expect(isModulePermission("pregnancy", "summaries")).toBe(true);
    expect(isModulePermission("general", "general_metrics")).toBe(true);
    expect(isModulePermission("general", "medications")).toBe(true);

    expect(isModulePermission("general", "day_metrics")).toBe(false);
    expect(isModulePermission("pregnancy", "general_metrics")).toBe(false);
    expect(isModulePermission("pregnancy", "medications")).toBe(false);
    expect(isModulePermission("general", "unknown")).toBe(false);
    expect(isModulePermission("pregnancy", "")).toBe(false);
  });

  it("两模块权限互斥且覆盖全部权限", () => {
    const pregnancy = new Set(permsForModule("pregnancy").map((p) => p.key));
    const general = new Set(permsForModule("general").map((p) => p.key));
    for (const k of pregnancy) expect(general.has(k)).toBe(false);
    expect(pregnancy.size + general.size).toBe(PERMS.length);
  });
});

describe("family tree metadata", () => {
  it("辈分从祖辈到孙辈共 5 层且都有标签", () => {
    expect([...GENERATIONS]).toEqual([-2, -1, 0, 1, 2]);
    for (const g of GENERATIONS) {
      expect(GENERATION_LABELS[g]).toBeTruthy();
    }
  });

  it("关系选项的辈分都合法且标签非空", () => {
    expect(RELATIONS.length).toBeGreaterThan(0);
    for (const r of RELATIONS) {
      expect(r.label.trim().length).toBeGreaterThan(0);
      expect((GENERATIONS as readonly number[]).includes(r.generation)).toBe(true);
    }
    expect(RELATIONS.find((r) => r.label === "父亲")?.generation).toBe(-1);
    expect(RELATIONS.find((r) => r.label === "母亲")?.generation).toBe(-1);
    expect(RELATIONS.find((r) => r.label === "配偶")?.generation).toBe(0);
    expect(RELATIONS.find((r) => r.label === "女儿")?.generation).toBe(1);
  });
});
