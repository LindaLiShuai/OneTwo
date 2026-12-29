import { describe, expect, it } from "vitest";
import { formatAge, relationToViewer, type KinMember } from "./kinship";

const owner: KinMember = { id: 1, role: "owner", relation: "本人", generation: 0, gender: "female" };
const father: KinMember = { id: 2, role: "member", relation: "父亲", generation: -1, gender: "male" };
const mother: KinMember = { id: 3, role: "member", relation: "母亲", generation: -1, gender: "female" };
const sister: KinMember = { id: 4, role: "member", relation: "姐妹", generation: 0, gender: "female" };
const brother: KinMember = { id: 5, role: "member", relation: "兄弟", generation: 0, gender: "male" };
const spouse: KinMember = { id: 6, role: "member", relation: "配偶", generation: 0, gender: "male" };
const daughter: KinMember = { id: 7, role: "member", relation: "女儿", generation: 1, gender: "female" };
const son: KinMember = { id: 8, role: "member", relation: "儿子", generation: 1, gender: "male" };
const grandpa: KinMember = { id: 9, role: "member", relation: "祖父", generation: -2, gender: "male" };
const granddaughter: KinMember = { id: 11, role: "member", relation: "孙女", generation: 2, gender: "female" };
const other: KinMember = { id: 12, role: "member", relation: "其他", generation: 0, gender: null };
const unknownSibling: KinMember = { id: 13, role: "member", relation: "兄弟", generation: 0, gender: null };
const unknownParent: KinMember = { id: 14, role: "member", relation: "父亲", generation: -1, gender: null };

describe("relationToViewer", () => {
  it("自己返回「我」", () => {
    expect(relationToViewer(owner, owner)).toBe("我");
    expect(relationToViewer(sister, sister)).toBe("我");
  });

  it("主账号视角直接使用成员的关系称谓", () => {
    expect(relationToViewer(owner, father)).toBe("父亲");
    expect(relationToViewer(owner, sister)).toBe("姐妹");
    expect(relationToViewer(owner, other)).toBe("其他");
  });

  it("成员看主账号时按主账号性别取反", () => {
    expect(relationToViewer(sister, owner)).toBe("姐妹");
    expect(relationToViewer(sister, { ...owner, gender: "male" })).toBe("兄弟");
    expect(relationToViewer(father, owner)).toBe("女儿");
    expect(relationToViewer(father, { ...owner, gender: "male" })).toBe("儿子");
    expect(relationToViewer(daughter, owner)).toBe("母亲");
    expect(relationToViewer(granddaughter, owner)).toBe("祖母");
    expect(relationToViewer(grandchildFixture(), { ...owner, gender: "male" })).toBe("祖父");
    expect(relationToViewer({ ...granddaughter, relation: "孙子", gender: "male" }, owner)).toBe("祖母");
  });

  it("直系亲属按辈分与性别推导", () => {
    expect(relationToViewer(sister, father)).toBe("父亲");
    expect(relationToViewer(sister, mother)).toBe("母亲");
    expect(relationToViewer(father, sister)).toBe("女儿");
    expect(relationToViewer(father, brother)).toBe("儿子");
    expect(relationToViewer(daughter, mother)).toBe("祖母");
    expect(relationToViewer(daughter, grandpa)).toBe("祖辈");
    expect(relationToViewer(grandpa, father)).toBe("儿子");
    expect(relationToViewer(grandpa, sister)).toBe("孙女");
    expect(relationToViewer(sister, grandpa)).toBe("祖父");
    expect(relationToViewer(daughter, sister)).toBe("姑姑");
    expect(relationToViewer(daughter, brother)).toBe("叔叔");
    expect(relationToViewer(sister, daughter)).toBe("侄女");
    expect(relationToViewer(sister, son)).toBe("侄子");
  });

  it("姻亲与配偶关系", () => {
    expect(relationToViewer(spouse, owner)).toBe("配偶");
    expect(relationToViewer(spouse, father)).toBe("配偶的父亲");
    expect(relationToViewer(spouse, sister)).toBe("配偶的姐妹");
    expect(relationToViewer(sister, spouse)).toBe("兄弟姐妹的配偶");
    expect(relationToViewer(other, spouse)).toBe("姻亲");
    expect(relationToViewer(father, spouse, "female")).toBe("女婿");
    expect(relationToViewer(father, { ...spouse, gender: "female" }, "male")).toBe("儿媳");
    expect(relationToViewer(father, spouse, "female")).not.toBe("儿媳");
    expect(relationToViewer(daughter, spouse)).toBe("父亲");
  });

  it("性别未填写时给出中性称谓", () => {
    expect(relationToViewer(sister, unknownParent)).toBe("父母");
    expect(relationToViewer(sister, unknownSibling)).toBe("兄弟姐妹");
    expect(relationToViewer(other, { ...daughter, gender: null })).toBe("子女");
    expect(relationToViewer(father, { ...spouse, gender: null }, "female")).toBe(
      "子女的配偶"
    );
  });

  it("「其他」关系按辈分回退", () => {
    expect(relationToViewer(sister, other)).toBe("同辈");
    expect(relationToViewer(father, other)).toBe("子女");
    expect(relationToViewer(other, owner)).toBe("同辈");
  });

  it("远超三代的按辈分统称", () => {
    const greatGrandpa: KinMember = {
      id: 99,
      role: "member",
      relation: "祖父",
      generation: -3,
      gender: "male",
    };
    expect(relationToViewer(owner, greatGrandpa)).toBe("祖父");
    expect(relationToViewer(greatGrandpa, sister)).toBe("孙辈");
    expect(relationToViewer(sister, { ...greatGrandpa, id: 97 })).toBe("祖辈");
  });
});

function grandchildFixture(): KinMember {
  return { ...granddaughter, id: 98, relation: "孙子", gender: "male" };
}

describe("formatAge", () => {
  it("周岁按生日是否已过计算", () => {
    expect(formatAge("1990-05-10", "2026-12-29")).toBe("36 岁");
    expect(formatAge("1990-12-29", "2026-12-29")).toBe("36 岁");
    expect(formatAge("1990-12-30", "2026-12-29")).toBe("35 岁");
  });

  it("两岁以下显示月龄，满 24 个月转周岁", () => {
    expect(formatAge("2026-12-29", "2026-12-29")).toBe("未满月");
    expect(formatAge("2026-11-29", "2026-12-29")).toBe("1 个月");
    expect(formatAge("2025-12-29", "2026-12-29")).toBe("12 个月");
    expect(formatAge("2025-01-01", "2026-12-29")).toBe("23 个月");
    expect(formatAge("2024-12-29", "2026-12-29")).toBe("2 岁");
    expect(formatAge("2024-12-30", "2026-12-29")).toBe("23 个月");
  });

  it("无效、缺失或未来日期返回 null", () => {
    expect(formatAge(null, "2026-12-29")).toBeNull();
    expect(formatAge("", "2026-12-29")).toBeNull();
    expect(formatAge("2026-02-30", "2026-12-29")).toBeNull();
    expect(formatAge("2027-01-01", "2026-12-29")).toBeNull();
    expect(formatAge("not-a-date", "2026-12-29")).toBeNull();
  });
});
