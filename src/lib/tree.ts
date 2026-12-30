import { GENERATIONS } from "./permissions";

export interface TreeMemberNode {
  id: number;
  relation: string;
  generation: number;
  gender: string | null;
  role: string;
  fatherMemberId: number | null;
  motherMemberId: number | null;
  /** 显式配偶成员 id（可选） */
  spouseMemberId?: number | null;
}

export interface SpouseLink {
  a: number;
  b: number;
}

/**
 * 配偶连线来源：
 * 1) 显式 spouseMemberId 字段（双向任一记录即可）；
 * 2) 主账号与其「配偶」称谓成员；
 * 3) 共同父母（某个成员的 father 与 mother 均存在）。
 */
export function deriveSpouseLinks(members: TreeMemberNode[]): SpouseLink[] {
  const byId = new Map(members.map((m) => [m.id, m]));
  const pairs = new Map<string, SpouseLink>();
  const add = (x: number, y: number) => {
    if (x === y || !byId.has(x) || !byId.has(y)) return;
    const [a, b] = x < y ? [x, y] : [y, x];
    pairs.set(`${a}-${b}`, { a, b });
  };
  for (const m of members) {
    if (m.spouseMemberId != null) add(m.id, m.spouseMemberId);
  }
  const owner = members.find((m) => m.role === "owner") ?? members.find((m) => m.relation === "本人");
  if (owner) {
    for (const m of members) {
      if (m.id !== owner.id && m.relation === "配偶" && m.generation === owner.generation) {
        add(owner.id, m.id);
      }
    }
  }
  for (const c of members) {
    if (c.fatherMemberId && c.motherMemberId && c.fatherMemberId !== c.motherMemberId) {
      add(c.fatherMemberId, c.motherMemberId);
    }
  }
  return [...pairs.values()];
}

/** 推断某成员已有的配偶 id（显式字段 / 主账号配偶 / 共同父母）；没有则返回 null */
export function findAnchorSpouseId(
  members: TreeMemberNode[],
  memberId: number
): number | null {
  const link = deriveSpouseLinks(members).find(
    (l) => l.a === memberId || l.b === memberId
  );
  if (!link) return null;
  return link.a === memberId ? link.b : link.a;
}

/** 卡片宽度（与 family-tree.tsx 的 w-28 保持一致） */
export const TREE_CARD_WIDTH = 112;
/** 同一行相邻卡片的最小中心间距（卡片宽 112 + 间距 16） */
export const TREE_PITCH = 128;

export interface TreeRowItem {
  id: number;
  /** 卡片中心相对行内容左侧的连续 x 坐标（px） */
  x: number;
}

export interface TreeRow {
  generation: number;
  /** 按 x 从左到右排列 */
  items: TreeRowItem[];
}

export interface TreeLayout {
  rows: TreeRow[];
  rowOf: Map<number, number>;
  xOf: Map<number, number>;
}

/**
 * 按辈分分行（上老下幼），横向使用连续坐标：
 * - 有父母的成员按「父母组合」分组，以双亲 x 的中点为锚点，多子女关于锚点按 128px 间距居中展开；
 * - 无父母但配偶已定位的成员贴到配偶相邻空位；
 * - 其余成员以配偶为单元从左侧依次排开；
 * - 行内冲突用保序最小位移投影（PAVA）保证最小间距 128px；
 * - 指定 selfId 时，其所在辈分行先排布其余成员：与本人同父母的剩余兄弟姐妹中，
 *   最右侧一位对齐父母中点、其余向左依次排开，再把「本人 + 配偶」按顺序追加到行末；
 * - 最后整体平移使首张卡片左侧留 8px。
 */
export function buildTreeLayout(members: TreeMemberNode[], selfId?: number | null): TreeLayout {
  const byId = new Map(members.map((m) => [m.id, m]));
  const partnerOf = new Map<number, number[]>();
  for (const l of deriveSpouseLinks(members)) {
    if (!partnerOf.has(l.a)) partnerOf.set(l.a, []);
    if (!partnerOf.has(l.b)) partnerOf.set(l.b, []);
    partnerOf.get(l.a)!.push(l.b);
    partnerOf.get(l.b)!.push(l.a);
  }
  for (const list of partnerOf.values()) list.sort((a, b) => a - b);

  const gens: number[] = [...GENERATIONS].filter((g) => members.some((m) => m.generation === g));
  for (const m of members) {
    if (!gens.includes(m.generation)) gens.push(m.generation);
  }
  gens.sort((a, b) => a - b);

  const placedX = new Map<number, number>();
  const rawRows: { generation: number; entries: Map<number, number> }[] = [];

  for (const g of gens) {
    const inGenAll = members
      .filter((m) => m.generation === g)
      .sort((a, b) => a.id - b.id);
    // 当前登录人所在辈分：先取出本人与配偶，其余成员照常排布后再把这一组追加到行末。
    // 若配偶在该行还有同父母的兄弟姐妹（而本人没有），把配偶排在本人前面，
    // 避免把配偶与其兄弟姐妹隔开导致两家连线交叉。
    const clusterIds: number[] = [];
    const self = selfId != null ? byId.get(selfId) : undefined;
    if (self && self.generation === g) {
      const partnerIds = (partnerOf.get(self.id) ?? []).filter((p) => {
        const pm = byId.get(p);
        return !!pm && pm.generation === g && p !== self.id;
      });
      const clusterMembers = new Set<number>([self.id, ...partnerIds]);
      const parentKeyOf = (m: TreeMemberNode): string | null => {
        const pids = [m.fatherMemberId, m.motherMemberId]
          .filter((p): p is number => p != null && p !== m.id && byId.has(p) && placedX.has(p))
          .filter((p, i, arr) => arr.indexOf(p) === i)
          .sort((a, b) => a - b);
        return pids.length > 0 ? pids.join("-") : null;
      };
      const hasSiblingInRow = (m: TreeMemberNode): boolean => {
        const key = parentKeyOf(m);
        if (!key) return false;
        return inGenAll.some(
          (o) => !clusterMembers.has(o.id) && parentKeyOf(o) === key
        );
      };
      const spouseHasSibling = partnerIds.some((p) => hasSiblingInRow(byId.get(p)!));
      if (partnerIds.length === 1 && spouseHasSibling && !hasSiblingInRow(self)) {
        clusterIds.push(partnerIds[0]);
      }
      clusterIds.push(self.id);
      for (const p of partnerIds) {
        if (!clusterIds.includes(p)) clusterIds.push(p);
      }
    }
    const clusterSet = new Set(clusterIds);
    const inGen = inGenAll.filter((m) => !clusterSet.has(m.id));
    const inGenIds = new Set(inGen.map((m) => m.id));
    const targets = new Map<number, number>();

    // 本人与同辈剩余兄弟姐妹共享的父母组合（用于把紧邻本人左侧的兄弟姐妹对齐父母中点）
    let selfParentKey: string | null = null;
    if (self && self.generation === g) {
      const pids = [self.fatherMemberId, self.motherMemberId]
        .filter((p): p is number => p != null && p !== self.id && byId.has(p) && placedX.has(p))
        .filter((p, i, arr) => arr.indexOf(p) === i);
      if (pids.length > 0) {
        selfParentKey = [...pids].sort((a, b) => a - b).join("-");
      }
    }

    // 1) 有父母的成员：按父母组合分组，以双亲 x 的中点为锚点展开
    const groups = new Map<string, { parents: number[]; children: number[]; anchor: number }>();
    for (const m of inGen) {
      const pids = [m.fatherMemberId, m.motherMemberId]
        .filter((p): p is number => p != null && p !== m.id && byId.has(p) && placedX.has(p))
        .filter((p, i, arr) => arr.indexOf(p) === i);
      if (pids.length === 0) continue;
      const key = [...pids].sort((a, b) => a - b).join("-");
      const group = groups.get(key);
      if (group) {
        group.children.push(m.id);
      } else {
        const anchor = pids.reduce((sum, p) => sum + placedX.get(p)!, 0) / pids.length;
        groups.set(key, { parents: pids, children: [m.id], anchor });
      }
    }
    const orderedGroups = [...groups.entries()].sort(
      (a, b) =>
        a[1].anchor - b[1].anchor ||
        (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)
    );
    for (const [key, group] of orderedGroups) {
      const kids = [...group.children].sort((a, b) => a - b);
      const n = kids.length;
      if (key === selfParentKey) {
        // 同父母的剩余兄弟姐妹：最右侧一位对齐父母中点，其余向左按间距排开
        kids.forEach((id, i) => {
          targets.set(id, group.anchor - (n - 1 - i) * TREE_PITCH);
        });
      } else {
        kids.forEach((id, i) => {
          targets.set(id, group.anchor + (i - (n - 1) / 2) * TREE_PITCH);
        });
      }
    }

    // 2) 无父母但配偶已定位的成员：贴到配偶左侧或右侧较空的一侧
    const pending = new Set(inGen.filter((m) => !targets.has(m.id)).map((m) => m.id));
    let progress = true;
    while (progress) {
      progress = false;
      for (const m of inGen) {
        if (!pending.has(m.id)) continue;
        const partner = (partnerOf.get(m.id) ?? []).find((p) => targets.has(p));
        if (partner == null) continue;
        const px = targets.get(partner)!;
        const occupied = [...targets.values()];
        const minDist = (cand: number) =>
          occupied.reduce((min, x) => Math.min(min, Math.abs(x - cand)), Infinity);
        const left = px - TREE_PITCH;
        const right = px + TREE_PITCH;
        targets.set(m.id, minDist(left) > minDist(right) ? left : right);
        pending.delete(m.id);
        progress = true;
      }
    }

    // 3) 其余成员：以配偶为单元依次排在已有成员右侧（无成员时从卡片半宽处开始）
    const left = inGen.filter((m) => !targets.has(m.id));
    const unitPlaced = new Set<number>();
    const units: number[][] = [];
    for (const m of left) {
      if (unitPlaced.has(m.id)) continue;
      const partner = (partnerOf.get(m.id) ?? []).find(
        (p) => p !== m.id && inGenIds.has(p) && !targets.has(p) && !unitPlaced.has(p)
      );
      const ids = partner != null ? [m.id, partner] : [m.id];
      ids.forEach((id) => unitPlaced.add(id));
      units.push(ids);
    }
    let cursor =
      targets.size > 0 ? Math.max(...targets.values()) + TREE_PITCH : TREE_CARD_WIDTH / 2;
    for (const ids of units) {
      for (const id of ids) {
        targets.set(id, cursor);
        cursor += TREE_PITCH;
      }
    }

    // 4) 保序最小位移投影（PAVA）：令 z_i = x_i - i*128 非递减
    const sorted = [...targets.entries()].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    const blocks: { sum: number; count: number }[] = [];
    sorted.forEach(([, target], i) => {
      blocks.push({ sum: target - i * TREE_PITCH, count: 1 });
      while (blocks.length >= 2) {
        const b = blocks[blocks.length - 1];
        const a = blocks[blocks.length - 2];
        if (a.sum / a.count > b.sum / b.count) {
          blocks.splice(-2, 2, { sum: a.sum + b.sum, count: a.count + b.count });
        } else {
          break;
        }
      }
    });
    const resolved = new Map<number, number>();
    let index = 0;
    for (const block of blocks) {
      const avg = block.sum / block.count;
      for (let k = 0; k < block.count; k++, index++) {
        resolved.set(sorted[index][0], avg + index * TREE_PITCH);
      }
    }
    if (clusterIds.length > 0) {
      let cursor: number;
      if (resolved.size > 0) {
        cursor = Math.max(...resolved.values()) + TREE_PITCH;
      } else {
        // 本行只有本人与配偶：尽量让本人位于其父母中点正下方，否则从行首开始相邻排布
        const parentIds = [self!.fatherMemberId, self!.motherMemberId].filter(
          (p): p is number => p != null && byId.has(p) && placedX.has(p)
        );
        cursor = parentIds.length
          ? parentIds.reduce((sum, p) => sum + placedX.get(p)!, 0) / parentIds.length
          : TREE_CARD_WIDTH / 2;
      }
      for (const id of clusterIds) {
        resolved.set(id, cursor);
        cursor += TREE_PITCH;
      }
    }
    rawRows.push({ generation: g, entries: resolved });
    for (const [id, x] of resolved) placedX.set(id, x);
  }

  const allX = [...placedX.values()];
  const minLeft = allX.length ? Math.min(...allX) - TREE_CARD_WIDTH / 2 : 0;
  const shift = allX.length ? 8 - minLeft : 0;
  const round = (v: number) => Math.round(v * 100) / 100;

  const rows: TreeRow[] = [];
  const rowOf = new Map<number, number>();
  const xOf = new Map<number, number>();
  rawRows.forEach((raw, rowIndex) => {
    const items = [...raw.entries]
      .map(([id, x]) => ({ id, x: round(x + shift) }))
      .sort((a, b) => a.x - b.x || a.id - b.id);
    rows.push({ generation: raw.generation, items });
    for (const item of items) {
      rowOf.set(item.id, rowIndex);
      xOf.set(item.id, item.x);
    }
  });

  return { rows, rowOf, xOf };
}

/** ←/→：同辈分行内循环移动 */
export function moveHorizontal(
  layout: TreeLayout,
  currentId: number,
  dir: -1 | 1
): number | null {
  const r = layout.rowOf.get(currentId);
  if (r == null) return null;
  const ids = layout.rows[r].items.map((item) => item.id);
  const idx = ids.indexOf(currentId);
  if (idx < 0) return null;
  if (ids.length <= 1) return currentId;
  return ids[(idx + dir + ids.length) % ids.length];
}

/**
 * ↑/↓：优先沿父母/子女边走；无对应边时退到相邻辈分分行中横向（x 距离）最近的成员。
 */
export function moveVertical(
  members: TreeMemberNode[],
  layout: TreeLayout,
  currentId: number,
  dir: -1 | 1
): number | null {
  const byId = new Map(members.map((m) => [m.id, m]));
  const cur = byId.get(currentId);
  if (!cur) return null;

  if (dir === -1) {
    const parentId = cur.fatherMemberId ?? cur.motherMemberId;
    if (parentId != null && byId.has(parentId)) return parentId;
  } else {
    const children = members
      .filter((m) => m.fatherMemberId === currentId || m.motherMemberId === currentId)
      .sort((x, y) => {
        const rx = layout.rowOf.get(x.id) ?? 0;
        const ry = layout.rowOf.get(y.id) ?? 0;
        if (rx !== ry) return rx - ry;
        return (layout.xOf.get(x.id) ?? 0) - (layout.xOf.get(y.id) ?? 0);
      });
    if (children.length > 0) return children[0].id;
  }

  const r = layout.rowOf.get(currentId);
  const x = layout.xOf.get(currentId);
  if (r == null || x == null) return null;
  const target = layout.rows[r + dir];
  if (!target) return null;
  let best: number | null = null;
  let bestDist = Infinity;
  for (const item of target.items) {
    const d = Math.abs(item.x - x);
    if (d < bestDist) {
      bestDist = d;
      best = item.id;
    }
  }
  return best;
}

/** 直系亲属：父母 / 配偶 / 子女 */
export function getCloseKin(
  members: TreeMemberNode[],
  memberId: number
): { parents: number[]; spouses: number[]; children: number[] } {
  const byId = new Map(members.map((m) => [m.id, m]));
  const me = byId.get(memberId);
  const parents: number[] = [];
  if (me?.fatherMemberId && byId.has(me.fatherMemberId)) parents.push(me.fatherMemberId);
  if (me?.motherMemberId && byId.has(me.motherMemberId)) parents.push(me.motherMemberId);
  const spouses = deriveSpouseLinks(members)
    .filter((l) => l.a === memberId || l.b === memberId)
    .map((l) => (l.a === memberId ? l.b : l.a));
  const children = members
    .filter((m) => m.fatherMemberId === memberId || m.motherMemberId === memberId)
    .sort((a, b) => a.id - b.id)
    .map((m) => m.id);
  return { parents, spouses, children };
}

export interface TreeRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface ConnectorPaths {
  /** 父母→子女的实线（正交：父母底部竖线 + 横向总线 + 子女顶部竖线） */
  parentPaths: string[];
  /** 配偶之间的水平实线 */
  spousePaths: string[];
  /** 未填写父母/配偶/子女的成员，用短虚线连接到相邻辈分方向示意 */
  orphanPaths: string[];
}

/** 根据成员卡片在画布中的位置，生成 SVG 连线路径（纯函数，便于测试） */
export function buildConnectorPaths(
  members: TreeMemberNode[],
  rects: Map<number, TreeRect> | Record<number, TreeRect>
): ConnectorPaths {
  const get = (id: number) => (rects instanceof Map ? rects.get(id) : rects[id]);
  const n = (v: number) => Math.round(v * 10) / 10;
  const byId = new Map(members.map((m) => [m.id, m]));
  const cx = (r: TreeRect) => (r.left + r.right) / 2;

  // 按父母组合分组，同一组子女共享一条横向总线
  const groups = new Map<string, { parents: number[]; children: number[] }>();
  for (const c of members) {
    if (!get(c.id)) continue;
    const parentIds = [c.fatherMemberId, c.motherMemberId]
      .filter((p): p is number => p != null && p !== c.id)
      .filter((p, i, arr) => arr.indexOf(p) === i)
      .filter((p) => {
        const pm = byId.get(p);
        return !!pm && !!get(p) && pm.generation === c.generation - 1;
      });
    if (parentIds.length === 0) continue;
    const key = [...parentIds].sort((a, b) => a - b).join("-");
    const g = groups.get(key) ?? { parents: parentIds, children: [] };
    g.children.push(c.id);
    groups.set(key, g);
  }

  interface Geom {
    parentRects: TreeRect[];
    childRects: TreeRect[];
    anchorX: number;
    anchorY: number;
    minX: number;
    maxX: number;
    parentBottom: number;
    childTop: number;
    minId: number;
    lane: number;
  }
  const geoms: Geom[] = [];
  const connected = new Set<number>();
  for (const g of groups.values()) {
    const parentRects = g.parents.map(get).filter((r): r is TreeRect => !!r);
    const childRects = g.children.map(get).filter((r): r is TreeRect => !!r);
    if (parentRects.length === 0 || childRects.length === 0) continue;
    const parentBottom = Math.max(...parentRects.map((r) => r.bottom));
    const childTop = Math.min(...childRects.map((r) => r.top));
    if (childTop <= parentBottom) continue;
    // 双亲：从夫妻中点（与配偶线同高）向下引线；单亲：从本人卡片底部引线
    const overlapTop = Math.max(...parentRects.map((r) => r.top));
    const overlapBottom = Math.min(...parentRects.map((r) => r.bottom));
    let anchorX: number;
    let anchorY: number;
    if (parentRects.length >= 2 && overlapBottom > overlapTop) {
      anchorX = parentRects.reduce((sum, r) => sum + cx(r), 0) / parentRects.length;
      anchorY = (overlapTop + overlapBottom) / 2;
    } else {
      anchorX = cx(parentRects[0]);
      anchorY = parentRects[0].bottom;
    }
    const xs = [anchorX, ...childRects.map(cx)];
    geoms.push({
      parentRects,
      childRects,
      anchorX,
      anchorY,
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      parentBottom,
      childTop,
      minId: Math.min(...g.parents, ...g.children),
      lane: 0,
    });
    g.parents.forEach((id) => connected.add(id));
    g.children.forEach((id) => connected.add(id));
  }

  // 同一行间隙内，横向范围相接/重叠的家庭组错开总线高度，避免拼成一条线
  const byGap = new Map<number, Geom[]>();
  for (const geom of geoms) {
    const key = Math.round(geom.parentBottom);
    const bucket = byGap.get(key) ?? [];
    bucket.push(geom);
    byGap.set(key, bucket);
  }
  for (const bucket of byGap.values()) {
    bucket.sort((a, b) => a.minX - b.minX || a.minId - b.minId);
    let runningMaxX = -Infinity;
    let lane = 0;
    for (const geom of bucket) {
      if (geom.minX <= runningMaxX + 8) {
        lane = (lane + 1) % 3;
        runningMaxX = Math.max(runningMaxX, geom.maxX);
      } else {
        lane = 0;
        runningMaxX = geom.maxX;
      }
      geom.lane = lane;
    }
  }

  const laneOffsets = [0, -6, 6];
  geoms.sort((a, b) => a.minId - b.minId || a.minX - b.minX);
  const parentPaths: string[] = [];
  for (const geom of geoms) {
    const rawY = (geom.parentBottom + geom.childTop) / 2 + laneOffsets[geom.lane];
    const y = n(Math.min(Math.max(rawY, geom.parentBottom + 6), geom.childTop - 6));
    const minX = n(geom.minX);
    const maxX = n(geom.maxX);
    if (maxX - minX < 0.5) {
      parentPaths.push(`M ${minX} ${n(geom.anchorY)} V ${n(geom.childTop)}`);
      continue;
    }
    const segs: string[] = [`M ${minX} ${y} H ${maxX}`];
    segs.push(`M ${n(geom.anchorX)} ${n(geom.anchorY)} V ${y}`);
    for (const cr of geom.childRects) segs.push(`M ${n(cx(cr))} ${y} V ${n(cr.top)}`);
    parentPaths.push(segs.join(" "));
  }

  const spousePaths: string[] = [];
  const spouseConnected = new Set<number>();
  for (const l of deriveSpouseLinks(members)) {
    const ra = get(l.a);
    const rb = get(l.b);
    if (!ra || !rb) continue;
    const [left, right] = ra.left <= rb.left ? [ra, rb] : [rb, ra];
    const gap = right.left - left.right;
    if (gap < 0) continue;
    const overlapTop = Math.max(left.top, right.top);
    const overlapBottom = Math.min(left.bottom, right.bottom);
    if (overlapBottom <= overlapTop) continue;
    const y = n((overlapTop + overlapBottom) / 2);
    spousePaths.push(`M ${n(left.right)} ${y} H ${n(right.left)}`);
    spouseConnected.add(l.a);
    spouseConnected.add(l.b);
  }

  const orphanPaths: string[] = [];
  const gens = members.map((m) => m.generation);
  const minGen = gens.length ? Math.min(...gens) : 0;
  const maxGen = gens.length ? Math.max(...gens) : 0;
  for (const m of members) {
    if (connected.has(m.id) || spouseConnected.has(m.id)) continue;
    const r = get(m.id);
    if (!r) continue;
    if (m.generation > minGen) {
      orphanPaths.push(`M ${n(cx(r))} ${n(r.top - 18)} V ${n(r.top)}`);
    } else if (m.generation < maxGen) {
      orphanPaths.push(`M ${n(cx(r))} ${n(r.bottom)} V ${n(r.bottom + 18)}`);
    }
  }

  return { parentPaths, spousePaths, orphanPaths };
}
