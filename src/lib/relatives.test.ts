import { describe, expect, it } from "vitest";
import {
  RELATIVE_GROUPS,
  RELATIVE_OPTIONS,
  deriveRelativeRelation,
  isRelativeType,
  relativeDisabledReason,
  relativeGeneration,
  relativeOption,
} from "./relatives";
import type { TreeMemberNode } from "./tree";

const anchor = (extra: Partial<TreeMemberNode> = {}): TreeMemberNode => ({
  id: 1,
  relation: "本人",
  generation: 0,
  gender: "male",
  role: "owner",
  fatherMemberId: null,
  motherMemberId: null,
  spouseMemberId: null,
  ...extra,
});

describe("relative options and generations", () => {
  it("按长辈 / 同辈 / 晚辈分组且覆盖 7 种亲属", () => {
    expect(RELATIVE_GROUPS.map((g) => g.label)).toEqual(["长辈", "同辈", "晚辈"]);
    expect(RELATIVE_OPTIONS.map((o) => o.type)).toEqual([
      "father",
      "mother",
      "spouse",
      "brother",
      "sister",
      "son",
      "daughter",
    ]);
    expect(isRelativeType("father")).toBe(true);
    expect(isRelativeType("uncle")).toBe(false);
    expect(relativeOption("son").generationDelta).toBe(1);
  });

  it("辈分超出 -2..2 时不可添加", () => {
    expect(relativeGeneration(0, "father")).toBe(-1);
    expect(relativeGeneration(0, "son")).toBe(1);
    expect(relativeGeneration(-2, "father")).toBeNull();
    expect(relativeGeneration(2, "son")).toBeNull();
    expect(relativeGeneration(-2, "brother")).toBe(-2);

    expect(relativeDisabledReason(anchor({ generation: -2 }), "father", [anchor({ generation: -2 })])).toContain(
      "辈分"
    );
    expect(relativeDisabledReason(anchor({ generation: 2 }), "son", [anchor({ generation: 2 })])).toContain(
      "辈分"
    );
  });

  it("已有父亲/母亲/配偶时对应选项禁用", () => {
    const a = anchor({ generation: 0, fatherMemberId: 2, motherMemberId: 3, role: "member" });
    const members = [a];
    expect(relativeDisabledReason(a, "father", members)).toBe("父亲已存在");
    expect(relativeDisabledReason(a, "mother", members)).toBe("母亲已存在");
    expect(relativeDisabledReason(a, "brother", members)).toBeNull();

    const owner = anchor({ id: 1, role: "owner", generation: 0 });
    const spouse = anchor({ id: 2, role: "member", relation: "配偶", gender: "female" });
    expect(relativeDisabledReason(owner, "spouse", [owner, spouse])).toBe("配偶已存在");

    const explicit = anchor({ id: 10, role: "member", generation: 0, spouseMemberId: 11 });
    const partner = anchor({ id: 11, role: "member", generation: 0, relation: "其他", gender: "female" });
    expect(relativeDisabledReason(explicit, "spouse", [explicit, partner])).toBe("配偶已存在");
  });
});

describe("deriveRelativeRelation labels relative to owner", () => {
  it("主账号直接添加直系/同辈", () => {
    expect(deriveRelativeRelation(anchor(), "father", "male")).toBe("父亲");
    expect(deriveRelativeRelation(anchor(), "mother", "female")).toBe("母亲");
    expect(deriveRelativeRelation(anchor(), "spouse", "female")).toBe("配偶");
    expect(deriveRelativeRelation(anchor(), "brother", "male")).toBe("兄弟");
    expect(deriveRelativeRelation(anchor(), "sister", "female")).toBe("姐妹");
    expect(deriveRelativeRelation(anchor(), "son", "male")).toBe("儿子");
    expect(deriveRelativeRelation(anchor(), "daughter", "female")).toBe("女儿");
  });

  it("给父亲/母亲添加父母得到祖辈", () => {
    const father = anchor({ relation: "父亲", generation: -1, role: "member" });
    const mother = anchor({ relation: "母亲", generation: -1, role: "member", gender: "female" });
    expect(deriveRelativeRelation(father, "father", "male")).toBe("祖父");
    expect(deriveRelativeRelation(father, "mother", "female")).toBe("祖母");
    expect(deriveRelativeRelation(mother, "father", "male")).toBe("外祖父");
    expect(deriveRelativeRelation(mother, "mother", "female")).toBe("外祖母");
  });

  it("给兄弟姐妹/父母/配偶添加子女", () => {
    const brother = anchor({ relation: "兄弟", generation: 0, role: "member" });
    const sister = anchor({ relation: "姐妹", generation: 0, role: "member", gender: "female" });
    expect(deriveRelativeRelation(brother, "son", "male")).toBe("侄子");
    expect(deriveRelativeRelation(sister, "daughter", "female")).toBe("侄女");

    const father = anchor({ relation: "父亲", generation: -1, role: "member" });
    expect(deriveRelativeRelation(father, "son", "male")).toBe("兄弟");
    expect(deriveRelativeRelation(father, "daughter", "female")).toBe("姐妹");

    const spouse = anchor({ relation: "配偶", generation: 0, role: "member", gender: "female" });
    expect(deriveRelativeRelation(spouse, "son", "male")).toBe("儿子");

    const son = anchor({ relation: "儿子", generation: 1, role: "member" });
    const daughter = anchor({ relation: "女儿", generation: 1, role: "member", gender: "female" });
    expect(deriveRelativeRelation(son, "son", "male")).toBe("孙子");
    expect(deriveRelativeRelation(daughter, "daughter", "female")).toBe("外孙女");
  });

  it("给兄弟姐妹添加兄弟姐妹/配偶的称谓", () => {
    const brother = anchor({ relation: "兄弟", generation: 0, role: "member" });
    expect(deriveRelativeRelation(brother, "sister", "female")).toBe("姐妹");
    expect(deriveRelativeRelation(brother, "spouse", "female")).toBe("兄弟的配偶");
    const father = anchor({ relation: "父亲", generation: -1, role: "member" });
    expect(deriveRelativeRelation(father, "brother", "male")).toBe("伯父");
    expect(deriveRelativeRelation(father, "sister", "female")).toBe("姑姑");
    const mother = anchor({ relation: "母亲", generation: -1, role: "member", gender: "female" });
    expect(deriveRelativeRelation(mother, "brother", "male")).toBe("舅舅");
    expect(deriveRelativeRelation(mother, "sister", "female")).toBe("姨妈");
  });

  it("给成员添加配偶", () => {
    const son = anchor({ relation: "儿子", generation: 1, role: "member" });
    expect(deriveRelativeRelation(son, "spouse", "female")).toBe("儿媳");
    const daughter = anchor({ relation: "女儿", generation: 1, role: "member", gender: "female" });
    expect(deriveRelativeRelation(daughter, "spouse", "male")).toBe("女婿");
    const father = anchor({ relation: "父亲", generation: -1, role: "member" });
    expect(deriveRelativeRelation(father, "spouse", "female")).toBe("母亲");
  });

  it("给子女添加另一位家长得到配偶；给孙辈添加父母得到子女", () => {
    const child = anchor({ relation: "儿子", generation: 1, role: "member" });
    expect(deriveRelativeRelation(child, "father", "male")).toBe("配偶");
    expect(deriveRelativeRelation(child, "mother", "female")).toBe("配偶");

    const grandson = anchor({ relation: "孙子", generation: 2, role: "member" });
    expect(deriveRelativeRelation(grandson, "father", "male")).toBe("儿子");
    expect(deriveRelativeRelation(grandson, "mother", "female")).toBe("儿媳");
  });

  it("给同辈成员添加父母为主账号父母，给同辈成员添加子女按性别", () => {
    const spouse = anchor({ relation: "配偶", generation: 0, role: "member", gender: "female" });
    expect(deriveRelativeRelation(spouse, "father", "male")).toBe("父亲");
    expect(deriveRelativeRelation(spouse, "mother", "female")).toBe("母亲");
  });
});
