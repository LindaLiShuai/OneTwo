export const GENDERS = ["male", "female"] as const;
export type Gender = (typeof GENDERS)[number];

export const GENDER_LABELS: Record<Gender, string> = {
  male: "男",
  female: "女",
};

export function asGender(raw: string | null | undefined): Gender | null {
  return raw === "male" || raw === "female" ? raw : null;
}

export interface KinMember {
  id: number;
  role: string;
  /** 相对主账号（本人）的关系称谓 */
  relation: string;
  /** 辈分：-2 祖辈 / -1 父辈 / 0 同辈 / 1 子辈 / 2 孙辈 */
  generation: number;
  gender: string | null;
}

function pick(
  gender: string | null | undefined,
  male: string,
  female: string,
  unknown: string
): string {
  const g = asGender(gender);
  if (g === "male") return male;
  if (g === "female") return female;
  return unknown;
}

const GRANDPARENT_RELATIONS = new Set(["祖父", "祖母", "外祖父", "外祖母"]);
const GRANDCHILD_RELATIONS = new Set(["孙子", "孙女", "外孙", "外孙女"]);

function genWord(delta: number): string {
  if (delta === 0) return "同辈";
  if (delta < 0) return delta <= -2 ? "祖辈" : "长辈";
  return delta >= 2 ? "孙辈" : "晚辈";
}

/** 主账号为视角的称谓取反：viewer.relation 是 viewer 相对主账号的关系，求主账号相对 viewer 的称谓 */
function invertOwnerRelation(viewer: KinMember, owner: KinMember): string {
  switch (viewer.relation) {
    case "配偶":
      return "配偶";
    case "兄弟":
    case "姐妹":
      return pick(owner.gender, "兄弟", "姐妹", "兄弟姐妹");
    case "父亲":
    case "母亲":
      return pick(owner.gender, "儿子", "女儿", "子女");
    case "祖父":
    case "祖母":
      return pick(owner.gender, "孙子", "孙女", "孙辈");
    case "外祖父":
    case "外祖母":
      return pick(owner.gender, "外孙", "外孙女", "孙辈");
    case "儿子":
    case "女儿":
      return pick(owner.gender, "父亲", "母亲", "父母");
    case "孙子":
    case "孙女":
      return pick(owner.gender, "祖父", "祖母", "祖辈");
    case "外孙":
    case "外孙女":
      return pick(owner.gender, "外祖父", "外祖母", "祖辈");
    default:
      return genWord(0 - viewer.generation);
  }
}

/**
 * 推导 target 相对 viewer（当前登录人）的称谓。
 * 成员的 relation / generation 都相对主账号（owner）存储；ownerGender 用于推导儿媳 / 女婿。
 * 无法精确推导的远亲/姻亲按辈分给出近似称谓。
 */
export function relationToViewer(
  viewer: KinMember,
  target: KinMember,
  ownerGender?: string | null
): string {
  if (target.id === viewer.id) return "我";
  if (target.role === "owner") return invertOwnerRelation(viewer, target);
  if (viewer.role === "owner" || viewer.relation === "本人") return target.relation;

  if (viewer.relation === "配偶") {
    return `配偶的${target.relation === "其他" ? "亲属" : target.relation}`;
  }
  if (target.relation === "配偶") {
    if (viewer.generation === 0) {
      return viewer.relation === "兄弟" || viewer.relation === "姐妹"
        ? "兄弟姐妹的配偶"
        : "姻亲";
    }
    if (viewer.generation === 1) {
      return pick(target.gender, "父亲", "母亲", "父母");
    }
    if (viewer.generation === -1) {
      const tG = asGender(target.gender);
      const oG = asGender(ownerGender);
      if (oG === "male" && tG === "female") return "儿媳";
      if (oG === "female" && tG === "male") return "女婿";
      return "子女的配偶";
    }
  }

  const delta = target.generation - viewer.generation;
  if (delta === 0) {
    if (target.relation === "其他") return "同辈";
    return pick(target.gender, "兄弟", "姐妹", "兄弟姐妹");
  }
  if (delta === -1) {
    if (viewer.generation === 1 && (viewer.relation === "儿子" || viewer.relation === "女儿")) {
      return pick(target.gender, "叔叔", "姑姑", "长辈");
    }
    return pick(target.gender, "父亲", "母亲", "父母");
  }
  if (delta === 1) {
    if (viewer.generation === 0 && (viewer.relation === "兄弟" || viewer.relation === "姐妹")) {
      return pick(target.gender, "侄子", "侄女", "晚辈");
    }
    return pick(target.gender, "儿子", "女儿", "子女");
  }
  if (delta === -2) {
    return GRANDPARENT_RELATIONS.has(target.relation)
      ? target.relation
      : pick(target.gender, "祖父", "祖母", "祖辈");
  }
  if (delta === 2) {
    return GRANDCHILD_RELATIONS.has(target.relation)
      ? target.relation
      : pick(target.gender, "孙子", "孙女", "孙辈");
  }
  return genWord(delta);
}

/** 出生日期 → 年龄展示（25 个月以下显示月龄，否则显示周岁）；无效或未来日期返回 null */
export function formatAge(birthDate: string | null | undefined, today: string): string | null {
  if (!birthDate) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  const t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today);
  if (!m || !t) return null;
  const by = Number(m[1]);
  const bm = Number(m[2]);
  const bd = Number(m[3]);
  const ty = Number(t[1]);
  const tm = Number(t[2]);
  const td = Number(t[3]);
  const probe = new Date(Date.UTC(by, bm - 1, bd));
  if (
    probe.getUTCFullYear() !== by ||
    probe.getUTCMonth() !== bm - 1 ||
    probe.getUTCDate() !== bd
  ) {
    return null;
  }
  if (birthDate > today) return null;
  let months = (ty - by) * 12 + (tm - bm);
  if (td < bd) months -= 1;
  if (months < 0) return null;
  if (months < 1) return "未满月";
  if (months < 24) return `${months} 个月`;
  let years = ty - by;
  if (tm < bm || (tm === bm && td < bd)) years -= 1;
  return `${years} 岁`;
}
