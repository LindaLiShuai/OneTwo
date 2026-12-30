import { describe, expect, it } from "vitest";
import {
  buildConnectorPaths,
  buildTreeLayout,
  deriveSpouseLinks,
  getCloseKin,
  moveHorizontal,
  moveVertical,
  TREE_CARD_WIDTH,
  type TreeMemberNode,
  type TreeRect,
} from "./tree";

function node(
  id: number,
  relation: string,
  generation: number,
  gender: string | null,
  extra: Partial<TreeMemberNode> = {}
): TreeMemberNode {
  return {
    id,
    relation,
    generation,
    gender,
    role: id === 7 ? "owner" : "member",
    fatherMemberId: null,
    motherMemberId: null,
    ...extra,
  };
}

// 1 祖父 / 2 祖母 → 5 父亲；3 外祖父 / 4 外祖母 → 6 母亲；
// 5、6 → 7 本人、9 兄弟；7、8 配偶 → 10 儿子、11 女儿；10 → 12 孙女
const FAMILY: TreeMemberNode[] = [
  node(1, "祖父", -2, "male"),
  node(2, "祖母", -2, "female"),
  node(3, "外祖父", -2, "male"),
  node(4, "外祖母", -2, "female"),
  node(5, "父亲", -1, "male", { fatherMemberId: 1, motherMemberId: 2 }),
  node(6, "母亲", -1, "female", { fatherMemberId: 3, motherMemberId: 4 }),
  node(7, "本人", 0, "male", { fatherMemberId: 5, motherMemberId: 6 }),
  node(8, "配偶", 0, "female"),
  node(9, "兄弟", 0, "male", { fatherMemberId: 5, motherMemberId: 6 }),
  node(10, "儿子", 1, "male", { fatherMemberId: 7, motherMemberId: 8 }),
  node(11, "女儿", 1, "female", { fatherMemberId: 7, motherMemberId: 8 }),
  node(12, "孙女", 2, "female", { fatherMemberId: 10 }),
];

const pairKey = (l: { a: number; b: number }) => `${l.a}-${l.b}`;

describe("deriveSpouseLinks", () => {
  it("推断主账号配偶与共同父母", () => {
    const links = deriveSpouseLinks(FAMILY).map(pairKey).sort();
    expect(links).toEqual(["1-2", "3-4", "5-6", "7-8"]);
  });

  it("同一对配偶不重复", () => {
    // 7/8 既是主账号配偶又是共同父母，只出现一次
    const links = deriveSpouseLinks(FAMILY).filter(
      (l) => (l.a === 7 && l.b === 8) || (l.a === 8 && l.b === 7)
    );
    expect(links).toHaveLength(1);
  });

  it("忽略不存在的成员与自环", () => {
    const links = deriveSpouseLinks([
      node(7, "本人", 0, "male"),
      node(8, "配偶", 0, "female"),
      node(13, "其他", 0, "male", { fatherMemberId: 7, motherMemberId: 7 }),
    ]);
    expect(links.map(pairKey).sort()).toEqual(["7-8"]);
  });

  it("显式 spouseMemberId 生成配偶连线，非主账号成员也可有配偶", () => {
    const members = [
      node(1, "本人", 0, "male", { role: "owner" }),
      node(2, "兄弟", 0, "male", { role: "member", spouseMemberId: 3 }),
      node(3, "其他", 0, "female", { role: "member", spouseMemberId: 2 }),
      node(4, "儿子", 1, "male", { role: "member", fatherMemberId: 1 }),
    ];
    expect(deriveSpouseLinks(members).map(pairKey)).toEqual(["2-3"]);
    const kin = getCloseKin(members, 2);
    expect(kin.spouses).toEqual([3]);
  });
});

describe("buildTreeLayout", () => {
  it("按辈分分行，子女落在父母中点正下方、多子女居中展开、配偶贴到空位", () => {
    const layout = buildTreeLayout(FAMILY);
    expect(layout.rows.map((r) => r.generation)).toEqual([-2, -1, 0, 1, 2]);
    expect(layout.rows.map((r) => r.items.map((it) => it.id))).toEqual([
      [1, 2, 3, 4],
      [5, 6],
      [8, 7, 9],
      [10, 11],
      [12],
    ]);
    // 祖辈两对配偶各自相邻
    expect(layout.xOf.get(1)).toBe(64);
    expect(layout.xOf.get(2)).toBe(192);
    expect(layout.xOf.get(3)).toBe(320);
    expect(layout.xOf.get(4)).toBe(448);
    // 父辈分别位于各自父母中点正下方：5=(64+192)/2、6=(320+448)/2
    expect(layout.xOf.get(5)).toBe(128);
    expect(layout.xOf.get(6)).toBe(384);
    // 7、9 以 5、6 的中点 256 为中心按 128px 展开：256 ∓ 64
    expect(layout.xOf.get(7)).toBe(192);
    expect(layout.xOf.get(9)).toBe(320);
    // 8 是 7 的配偶：右侧 320 已被 9 占用，贴到左侧 64
    expect(layout.xOf.get(8)).toBe(64);
    expect(layout.rowOf.get(8)).toBe(2);
    // 10、11 以 7、8 的中点 128 为中心展开
    expect(layout.xOf.get(10)).toBe(64);
    expect(layout.xOf.get(11)).toBe(192);
    expect(layout.xOf.get(12)).toBe(64);
    // 首张卡片左侧留 8px，行内相邻卡片中心距不少于 128px
    expect(Math.min(...layout.xOf.values()) - TREE_CARD_WIDTH / 2).toBe(8);
    for (const row of layout.rows) {
      for (let i = 1; i < row.items.length; i++) {
        expect(row.items[i].x - row.items[i - 1].x).toBeGreaterThanOrEqual(128);
      }
    }
  });

  it("非相邻 id 的配偶会被拉到一起", () => {
    const members = [
      node(5, "父亲", -1, "male"),
      node(9, "其他", -1, "male"),
      node(12, "母亲", -1, "female"),
      node(7, "本人", 0, "male", { fatherMemberId: 5, motherMemberId: 12 }),
    ];
    const layout = buildTreeLayout(members);
    expect(layout.rows[0].items.map((it) => it.id)).toEqual([5, 12, 9]);
  });

  it("同一行父母锚点冲突时保持顺序并压缩到最小间距", () => {
    // 两家各 3 个子女，原始目标在中间重叠（248 与 248），需整体均匀展开
    const members = [
      node(1, "家人", -1, "male"),
      node(2, "家人", -1, "female"),
      node(3, "家人", -1, "male"),
      node(4, "家人", -1, "female"),
      node(5, "家人", 0, "male", { fatherMemberId: 1, motherMemberId: 2 }),
      node(6, "家人", 0, "male", { fatherMemberId: 1, motherMemberId: 2 }),
      node(7, "家人", 0, "female", { fatherMemberId: 1, motherMemberId: 2 }),
      node(8, "家人", 0, "male", { fatherMemberId: 3, motherMemberId: 4 }),
      node(9, "家人", 0, "male", { fatherMemberId: 3, motherMemberId: 4 }),
      node(10, "家人", 0, "female", { fatherMemberId: 3, motherMemberId: 4 }),
    ];
    const layout = buildTreeLayout(members);
    const kids = layout.rows[1].items;
    expect(kids.map((it) => it.id)).toEqual([5, 6, 7, 8, 9, 10]);
    kids.forEach((it, i) => {
      if (i > 0) expect(it.x - kids[i - 1].x).toBe(128);
    });
    expect(layout.rows[0].items.map((it) => it.id)).toEqual([1, 2, 3, 4]);
  });

  it("指定本人后，其余同辈仍按父母中点居中，本人与配偶相邻追加到行末", () => {
    const layout = buildTreeLayout(FAMILY, 7);
    expect(layout.rows.map((r) => r.items.map((it) => it.id))).toEqual([
      [1, 2, 3, 4],
      [5, 6],
      [9, 7, 8],
      [10, 11],
      [12],
    ]);
    expect(layout.xOf.get(1)).toBe(64);
    expect(layout.xOf.get(2)).toBe(192);
    expect(layout.xOf.get(3)).toBe(320);
    expect(layout.xOf.get(4)).toBe(448);
    expect(layout.xOf.get(5)).toBe(128);
    expect(layout.xOf.get(6)).toBe(384);
    // 其余同辈 9 单独居中于父母（5、6）中点 256；本人 7、配偶 8 相邻排在行末
    expect(layout.xOf.get(9)).toBe(256);
    expect(layout.xOf.get(7)).toBe(384);
    expect(layout.xOf.get(8)).toBe(512);
    // 子女行以移动后的夫妻中点 (384+512)/2 = 448 为锚点展开
    expect(layout.xOf.get(10)).toBe(384);
    expect(layout.xOf.get(11)).toBe(512);
    expect(layout.xOf.get(12)).toBe(384);
    expect(Math.min(...layout.xOf.values()) - TREE_CARD_WIDTH / 2).toBe(8);
    for (const row of layout.rows) {
      for (let i = 1; i < row.items.length; i++) {
        expect(row.items[i].x - row.items[i - 1].x).toBeGreaterThanOrEqual(128);
      }
    }
  });

  it("本人位于多子女末尾：紧邻本人左侧的姐妹对齐父母中点，本人与配偶排在右侧且子女跟随", () => {
    const demo: TreeMemberNode[] = [
      node(2, "祖父", -2, "male"),
      node(3, "祖母", -2, "female"),
      node(4, "外祖父", -2, "male"),
      node(5, "外祖母", -2, "female"),
      node(6, "父亲", -1, "male", { fatherMemberId: 2, motherMemberId: 3 }),
      node(7, "母亲", -1, "female", {
        fatherMemberId: 4,
        motherMemberId: 5,
        role: "member",
      }),
      node(1, "本人", 0, "male", {
        fatherMemberId: 6,
        motherMemberId: 7,
        role: "owner",
      }),
      node(9, "兄弟", 0, "male", { fatherMemberId: 6, motherMemberId: 7 }),
      node(10, "姐妹", 0, "female", { fatherMemberId: 6, motherMemberId: 7 }),
      node(8, "配偶", 0, "female"),
      node(11, "儿子", 1, "male", { fatherMemberId: 1, motherMemberId: 8 }),
      node(12, "女儿", 1, "female", { fatherMemberId: 1, motherMemberId: 8 }),
      node(13, "孙女", 2, "female", { fatherMemberId: 11 }),
    ];
    const layout = buildTreeLayout(demo, 1);
    expect(layout.rows.map((r) => r.items.map((it) => it.id))).toEqual([
      [2, 3, 4, 5],
      [6, 7],
      [9, 10, 1, 8],
      [11, 12],
      [13],
    ]);
    expect(layout.xOf.get(6)).toBe(128);
    expect(layout.xOf.get(7)).toBe(384);
    // 9、10 与本人同父母：最右侧的 10 对齐父母（6、7）中点 256，9 在其左侧保持 128 间距
    expect(layout.xOf.get(9)).toBe(128);
    expect(layout.xOf.get(10)).toBe(256);
    expect((layout.xOf.get(6)! + layout.xOf.get(7)!) / 2).toBe(layout.xOf.get(10));
    expect(layout.xOf.get(1)).toBe(384);
    expect(layout.xOf.get(8)).toBe(512);
    expect(layout.xOf.get(11)).toBe(384);
    expect(layout.xOf.get(12)).toBe(512);
    expect(layout.xOf.get(13)).toBe(384);
  });

  it("同辈兄弟姐妹多于两人时：最右侧兄弟姐妹对齐父母中点，其余向左排开", () => {
    const members: TreeMemberNode[] = [
      node(6, "父亲", -1, "male"),
      node(7, "母亲", -1, "female", { role: "member" }),
      node(1, "本人", 0, "male", {
        role: "owner",
        fatherMemberId: 6,
        motherMemberId: 7,
      }),
      node(8, "配偶", 0, "female"),
      node(9, "兄弟", 0, "male", { fatherMemberId: 6, motherMemberId: 7 }),
      node(10, "姐妹", 0, "female", { fatherMemberId: 6, motherMemberId: 7 }),
      node(14, "妹妹", 0, "female", { fatherMemberId: 6, motherMemberId: 7 }),
    ];
    const layout = buildTreeLayout(members, 1);
    expect(layout.rows[1].items.map((it) => it.id)).toEqual([9, 10, 14, 1, 8]);
    const parentMid = (layout.xOf.get(6)! + layout.xOf.get(7)!) / 2;
    expect(layout.xOf.get(14)).toBe(parentMid);
    expect(layout.xOf.get(10)).toBe(parentMid - 128);
    expect(layout.xOf.get(9)).toBe(parentMid - 256);
    expect(layout.xOf.get(1)).toBe(parentMid + 128);
    expect(layout.xOf.get(8)).toBe(parentMid + 256);
    for (let i = 1; i < layout.rows[1].items.length; i++) {
      expect(layout.rows[1].items[i].x - layout.rows[1].items[i - 1].x).toBe(128);
    }
  });

  it("同辈只有本人与配偶时二人相邻，本人尽量位于父母中点下方", () => {
    const layout = buildTreeLayout(FAMILY, 5);
    expect(layout.rows[1].items.map((it) => it.id)).toEqual([5, 6]);
    expect(layout.xOf.get(5)).toBe(192);
    expect(layout.xOf.get(6)).toBe(320);
    // 5 的父母 1、2 在 128、256，中点 192 正好是 5 的位置
    expect((layout.xOf.get(1)! + layout.xOf.get(2)!) / 2).toBe(layout.xOf.get(5));
    // 下一辈子女行随夫妻中点重新锚定
    expect(layout.xOf.get(7)).toBe(192);
    expect(layout.xOf.get(9)).toBe(320);
  });

  it("配偶与同辈兄弟姐妹同父母时，配偶排在本人前面避免交叉", () => {
    // 李永光/谢世容 → 李将、李帅；张勇/王兰 → 张婷（本人，李帅配偶）
    const members: TreeMemberNode[] = [
      node(1, "父亲", -1, "male"),
      node(2, "母亲", -1, "female"),
      node(3, "父亲", -1, "male"),
      node(4, "母亲", -1, "female"),
      node(5, "配偶的兄弟", 0, "male", { fatherMemberId: 1, motherMemberId: 2 }),
      node(6, "本人", 0, "female", { role: "owner", fatherMemberId: 3, motherMemberId: 4 }),
      node(7, "配偶", 0, "male", { fatherMemberId: 1, motherMemberId: 2 }),
    ];
    const layout = buildTreeLayout(members, 6);
    expect(layout.rows.map((r) => r.items.map((it) => it.id))).toEqual([
      [1, 2, 3, 4],
      [5, 7, 6],
    ]);
    expect(layout.xOf.get(1)).toBe(64);
    expect(layout.xOf.get(2)).toBe(192);
    expect(layout.xOf.get(3)).toBe(320);
    expect(layout.xOf.get(4)).toBe(448);
    expect(layout.xOf.get(5)).toBe(128);
    expect(layout.xOf.get(7)).toBe(256);
    expect(layout.xOf.get(6)).toBe(384);
    // 本人位于张勇/王兰中点正下方，李永光/谢世容的两个儿子相邻
    expect((layout.xOf.get(3)! + layout.xOf.get(4)!) / 2).toBe(layout.xOf.get(6));
    expect(layout.xOf.get(7)! - layout.xOf.get(5)!).toBe(128);
  });
});

describe("moveHorizontal", () => {
  const layout = buildTreeLayout(FAMILY);
  it("同辈内左右移动并在两端循环（按 x 从左到右：8、7、9）", () => {
    expect(moveHorizontal(layout, 7, 1)).toBe(9);
    expect(moveHorizontal(layout, 9, 1)).toBe(8);
    expect(moveHorizontal(layout, 8, 1)).toBe(7);
    expect(moveHorizontal(layout, 7, -1)).toBe(8);
    expect(moveHorizontal(layout, 8, -1)).toBe(9);
  });
  it("单人一行保持不动", () => {
    expect(moveHorizontal(layout, 12, 1)).toBe(12);
    expect(moveHorizontal(layout, 12, -1)).toBe(12);
  });
  it("父辈行只有 5、6 时仍可循环", () => {
    expect(moveHorizontal(layout, 5, -1)).toBe(6);
    expect(moveHorizontal(layout, 6, 1)).toBe(5);
    expect(moveHorizontal(layout, 5, 1)).toBe(6);
    expect(moveHorizontal(layout, 6, -1)).toBe(5);
  });
  it("未知成员返回 null", () => {
    expect(moveHorizontal(layout, 99, 1)).toBeNull();
  });
});

describe("moveVertical", () => {
  const layout = buildTreeLayout(FAMILY);
  it("↑ 优先沿父亲/母亲边", () => {
    expect(moveVertical(FAMILY, layout, 7, -1)).toBe(5);
    expect(moveVertical(FAMILY, layout, 10, -1)).toBe(7);
    expect(moveVertical(FAMILY, layout, 12, -1)).toBe(10);
    expect(moveVertical(FAMILY, layout, 5, -1)).toBe(1);
  });

  it("↓ 优先沿子女边（按行/x 顺序取第一个）", () => {
    expect(moveVertical(FAMILY, layout, 7, 1)).toBe(10);
    expect(moveVertical(FAMILY, layout, 8, 1)).toBe(10);
    expect(moveVertical(FAMILY, layout, 10, 1)).toBe(12);
    expect(moveVertical(FAMILY, layout, 5, 1)).toBe(7);
  });

  it("没有父母/子女边时退到相邻辈分横向（x 距离）最近的成员", () => {
    // 8 在最左（x=64），上一辈 5（x=128）、6（x=384），最近为 5
    expect(moveVertical(FAMILY, layout, 8, -1)).toBe(5);
    // 9 在 x=320，下一辈 10（x=64）、11（x=192），最近为 11
    expect(moveVertical(FAMILY, layout, 9, 1)).toBe(11);
    // 1 在祖辈行（第 0 行），再向上无处可去
    expect(moveVertical(FAMILY, layout, 1, -1)).toBeNull();
    // 12 在孙辈行（最后一行），再向下无处可去
    expect(moveVertical(FAMILY, layout, 12, 1)).toBeNull();
  });
});

describe("getCloseKin", () => {
  it("返回父母、配偶与子女", () => {
    expect(getCloseKin(FAMILY, 7)).toEqual({
      parents: [5, 6],
      spouses: [8],
      children: [10, 11],
    });
    expect(getCloseKin(FAMILY, 8)).toEqual({
      parents: [],
      spouses: [7],
      children: [10, 11],
    });
    expect(getCloseKin(FAMILY, 10)).toEqual({
      parents: [7, 8],
      spouses: [],
      children: [12],
    });
  });

  it("缺失的成员不会被返回", () => {
    const members = [
      node(1, "本人", 0, "male", { fatherMemberId: 99 }),
      node(2, "儿子", 1, "male", { fatherMemberId: 1 }),
    ];
    expect(getCloseKin(members, 1)).toEqual({ parents: [], spouses: [], children: [2] });
  });
});

describe("buildConnectorPaths", () => {
  const rect = (left: number, top: number): TreeRect => ({
    left,
    top,
    right: left + 112,
    bottom: top + 120,
    width: 112,
    height: 120,
  });
  // 父辈行 top=0；同辈行 top=160；子辈行 top=320；孙辈行 top=480
  const members: TreeMemberNode[] = [
    node(5, "父亲", -1, "male"),
    node(6, "母亲", -1, "female"),
    node(7, "本人", 0, "male", { fatherMemberId: 5, motherMemberId: 6 }),
    node(9, "兄弟", 0, "male", { fatherMemberId: 5, motherMemberId: 6 }),
    node(10, "儿子", 1, "male", { fatherMemberId: 7 }),
    node(12, "孙女", 2, "female", { fatherMemberId: 10 }),
    node(13, "其他", 0, "male"),
  ];
  const rects = new Map<number, TreeRect>([
    [5, rect(0, 0)],
    [6, rect(128, 0)],
    [7, rect(0, 160)],
    [9, rect(128, 160)],
    [10, rect(0, 320)],
    [12, rect(0, 480)],
    [13, rect(256, 160)],
  ]);

  it("父母从夫妻中点向下引线接子女，单亲从卡片底部引出，配偶水平相连，无关系成员挂虚线", () => {
    const paths = buildConnectorPaths(members, rects);
    expect(paths.parentPaths).toEqual([
      "M 56 140 H 184 M 120 60 V 140 M 56 140 V 160 M 184 140 V 160",
      "M 56 280 V 320",
      "M 56 440 V 480",
    ]);
    expect(paths.spousePaths).toEqual(["M 112 60 H 128"]);
    expect(paths.orphanPaths).toEqual(["M 312 142 V 160"]);
  });

  it("同间隙内横向范围相接的家庭组会错开总线高度，不拼成一条线", () => {
    // 第一组：父母 5(cx56)、6(cx184) 中点 cx120 → 子女 7(cx184)；范围 [120,184]
    // 第二组：父母 8(cx312)、14(cx440) 中点 cx376 → 子女 9(cx184)；范围 [184,376]，与第一组在 x=184 相接
    const ns = [
      node(5, "父亲", -1, "male"),
      node(6, "母亲", -1, "female"),
      node(7, "本人", 0, "male", { fatherMemberId: 5, motherMemberId: 6 }),
      node(8, "父亲", -1, "male"),
      node(14, "母亲", -1, "female"),
      node(9, "兄弟", 0, "male", { fatherMemberId: 8, motherMemberId: 14 }),
    ];
    const nsRects = new Map<number, TreeRect>([
      [5, rect(0, 0)],
      [6, rect(128, 0)],
      [8, rect(256, 0)],
      [14, rect(384, 0)],
      [7, rect(128, 160)],
      [9, rect(128, 160)],
    ]);
    const paths = buildConnectorPaths(ns, nsRects);
    expect(paths.parentPaths).toEqual([
      "M 120 140 H 184 M 120 60 V 140 M 184 140 V 160",
      "M 184 134 H 376 M 376 60 V 134 M 184 134 V 160",
    ]);
  });

  it("父母辈分不符时不连线，退为无关系成员", () => {
    const bad = [
      node(5, "父亲", -1, "male"),
      node(14, "其他", 1, "male", { fatherMemberId: 5 }),
    ];
    const badRects = new Map<number, TreeRect>([
      [5, rect(0, 0)],
      [14, rect(0, 160)],
    ]);
    const paths = buildConnectorPaths(bad, badRects);
    expect(paths.parentPaths).toEqual([]);
    expect(paths.orphanPaths).toEqual(["M 56 120 V 138", "M 56 142 V 160"]);
  });

  it("缺少卡片位置的成员不会产生连线", () => {
    const paths = buildConnectorPaths(members, new Map());
    expect(paths.parentPaths).toEqual([]);
    expect(paths.spousePaths).toEqual([]);
    expect(paths.orphanPaths).toEqual([]);
  });

  it("按布局生成连线：子女居中于父母中点下方，各家总线不相接，远距配偶仍画线", () => {
    const layout = buildTreeLayout(FAMILY);
    const layoutRects = new Map<number, TreeRect>();
    layout.rows.forEach((row, r) => {
      for (const item of row.items) {
        layoutRects.set(item.id, rect(item.x - TREE_CARD_WIDTH / 2, r * 160));
      }
    });
    const paths = buildConnectorPaths(FAMILY, layoutRects);
    expect(paths.parentPaths).toEqual([
      // 1、2 中点 128 → 5(128)：垂直一线
      "M 128 60 V 160",
      // 3、4 中点 384 → 6(384)：垂直一线
      "M 384 60 V 160",
      // 5、6 中点 256 → 7(192)、9(320)
      "M 192 300 H 320 M 256 220 V 300 M 192 300 V 320 M 320 300 V 320",
      // 7、8 中点 128 → 10(64)、11(192)
      "M 64 460 H 192 M 128 380 V 460 M 64 460 V 480 M 192 460 V 480",
      // 10(64) → 12(64)：单亲垂直一线
      "M 64 600 V 640",
    ]);
    expect(new Set(paths.spousePaths)).toEqual(
      new Set([
        "M 120 60 H 136",
        "M 376 60 H 392",
        "M 184 220 H 328", // 5、6 相距较远，配偶线仍然绘制
        "M 120 380 H 136",
      ])
    );
    expect(paths.orphanPaths).toEqual([]);
  });

  it("配偶与兄弟姐妹同父母时，两家父母连线范围互不重叠", () => {
    const ns: TreeMemberNode[] = [
      node(1, "父亲", -1, "male"),
      node(2, "母亲", -1, "female"),
      node(3, "父亲", -1, "male"),
      node(4, "母亲", -1, "female"),
      node(5, "配偶的兄弟", 0, "male", { fatherMemberId: 1, motherMemberId: 2 }),
      node(6, "本人", 0, "female", { role: "owner", fatherMemberId: 3, motherMemberId: 4 }),
      node(7, "配偶", 0, "male", { fatherMemberId: 1, motherMemberId: 2 }),
    ];
    const layout = buildTreeLayout(ns, 6);
    const layoutRects = new Map<number, TreeRect>();
    layout.rows.forEach((row, r) => {
      for (const item of row.items) {
        layoutRects.set(item.id, rect(item.x - TREE_CARD_WIDTH / 2, r * 160));
      }
    });
    const paths = buildConnectorPaths(ns, layoutRects);
    expect(paths.parentPaths).toEqual([
      // 1、2 中点 128 → 5(128)、7(256)
      "M 128 140 H 256 M 128 60 V 140 M 128 140 V 160 M 256 140 V 160",
      // 3、4 中点 384 → 6(384)：垂直一线，与上一组无交集
      "M 384 60 V 160",
    ]);
  });
});
