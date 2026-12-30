export const FAMILY_MODULES = ["pregnancy", "general"] as const;
export type FamilyModule = (typeof FAMILY_MODULES)[number];

export const MODULE_LABELS: Record<FamilyModule, string> = {
  pregnancy: "孕期",
  general: "常规",
};

export const PERMS = [
  { key: "day_metrics", label: "每日指标", module: "pregnancy" },
  { key: "day_notes", label: "每日备注", module: "pregnancy" },
  { key: "meals", label: "菜单记录", module: "pregnancy" },
  { key: "checkups_record", label: "产检记录", module: "pregnancy" },
  { key: "checkups_status", label: "产检状态", module: "pregnancy" },
  { key: "summaries", label: "周/月总结", module: "pregnancy" },
  { key: "general_metrics", label: "常规指标", module: "general" },
  { key: "medications", label: "用药记录", module: "general" },
] as const satisfies readonly { key: string; label: string; module: FamilyModule }[];

export type PermissionKey = (typeof PERMS)[number]["key"];

export function permsForModule(module: FamilyModule) {
  return PERMS.filter((p) => p.module === module);
}

export function isModulePermission(module: FamilyModule, key: string): key is PermissionKey {
  return PERMS.some((p) => p.module === module && p.key === key);
}

export const GENERATION_LABELS: Record<number, string> = {
  [-2]: "祖辈",
  [-1]: "父辈",
  0: "同辈",
  1: "子辈",
  2: "孙辈",
};

export const GENERATIONS = [-2, -1, 0, 1, 2] as const;

export const RELATIONS = [
  { label: "本人", generation: 0 },
  { label: "配偶", generation: 0 },
  { label: "兄弟", generation: 0 },
  { label: "姐妹", generation: 0 },
  { label: "父亲", generation: -1 },
  { label: "母亲", generation: -1 },
  { label: "祖父", generation: -2 },
  { label: "祖母", generation: -2 },
  { label: "外祖父", generation: -2 },
  { label: "外祖母", generation: -2 },
  { label: "儿子", generation: 1 },
  { label: "女儿", generation: 1 },
  { label: "孙子", generation: 2 },
  { label: "孙女", generation: 2 },
  { label: "外孙", generation: 2 },
  { label: "外孙女", generation: 2 },
  { label: "其他", generation: 0 },
] as const;

export const NO_PERM_ERROR = "没有该模块的编辑权限";

/** 合并可见名单与各项目代记人（可写自动包含可见） */
export function unionViewerIds(
  viewers: readonly number[] | null | undefined,
  grants: Record<string, readonly number[]> | null | undefined
): number[] {
  const set = new Set<number>();
  for (const id of viewers ?? []) {
    if (Number.isInteger(id)) set.add(id);
  }
  for (const ids of Object.values(grants ?? {})) {
    for (const id of ids ?? []) {
      if (Number.isInteger(id)) set.add(id);
    }
  }
  return Array.from(set);
}

/**
 * 规范化可见与代记授权：
 * - 忽略无效成员、无效权限项与重复项
 * - 可写自动包含可见：所有代记人都会并入可见名单
 */
export function normalizeAccessSettings(
  input: {
    viewers?: readonly number[] | null;
    grants?: Record<string, readonly number[]> | null;
  },
  validUserIds: ReadonlySet<number>,
  allowedPerms: readonly string[]
): { viewers: number[]; grants: Record<string, number[]> } {
  const viewerSet = new Set<number>();
  for (const raw of input.viewers ?? []) {
    const id = Number(raw);
    if (Number.isInteger(id) && validUserIds.has(id)) viewerSet.add(id);
  }
  const allowed = new Set(allowedPerms);
  const grants: Record<string, number[]> = {};
  for (const [perm, rawIds] of Object.entries(input.grants ?? {})) {
    if (!allowed.has(perm)) continue;
    const ids = new Set<number>();
    for (const raw of rawIds ?? []) {
      const id = Number(raw);
      if (Number.isInteger(id) && validUserIds.has(id)) {
        ids.add(id);
        viewerSet.add(id);
      }
    }
    if (ids.size > 0) grants[perm] = Array.from(ids);
  }
  return { viewers: Array.from(viewerSet), grants };
}
