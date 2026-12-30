import { GENERATIONS } from "./permissions";
import { asGender, type KinMember } from "./kinship";
import { findAnchorSpouseId, type TreeMemberNode } from "./tree";

export type RelativeType =
  | "father"
  | "mother"
  | "spouse"
  | "brother"
  | "sister"
  | "son"
  | "daughter";

export interface RelativeOption {
  type: RelativeType;
  label: string;
  /** 相对被点击成员的辈分差 */
  generationDelta: number;
}

export const RELATIVE_GROUPS: readonly {
  label: string;
  items: readonly RelativeOption[];
}[] = [
  {
    label: "长辈",
    items: [
      { type: "father", label: "父亲", generationDelta: -1 },
      { type: "mother", label: "母亲", generationDelta: -1 },
    ],
  },
  {
    label: "同辈",
    items: [
      { type: "spouse", label: "配偶", generationDelta: 0 },
      { type: "brother", label: "兄弟", generationDelta: 0 },
      { type: "sister", label: "姐妹", generationDelta: 0 },
    ],
  },
  {
    label: "晚辈",
    items: [
      { type: "son", label: "儿子", generationDelta: 1 },
      { type: "daughter", label: "女儿", generationDelta: 1 },
    ],
  },
] as const;

export const RELATIVE_OPTIONS: readonly RelativeOption[] = RELATIVE_GROUPS.flatMap(
  (g) => g.items
);

export function isRelativeType(raw: string): raw is RelativeType {
  return RELATIVE_OPTIONS.some((o) => o.type === raw);
}

export function relativeOption(type: RelativeType): RelativeOption {
  const found = RELATIVE_OPTIONS.find((o) => o.type === type);
  if (!found) throw new Error(`未知的亲属类型：${type}`);
  return found;
}

/** 新成员相对被点击成员的辈分；超出祖辈至孙辈范围时返回 null */
export function relativeGeneration(
  anchorGeneration: number,
  type: RelativeType
): number | null {
  const gen = anchorGeneration + relativeOption(type).generationDelta;
  return (GENERATIONS as readonly number[]).includes(gen) ? gen : null;
}

/** 某亲属选项当前是否可添加；可添加返回 null，否则返回禁用原因 */
export function relativeDisabledReason(
  anchor: KinMember & Pick<TreeMemberNode, "fatherMemberId" | "motherMemberId" | "spouseMemberId">,
  type: RelativeType,
  members: TreeMemberNode[]
): string | null {
  if (relativeGeneration(anchor.generation, type) == null) {
    return "超出可添加的辈分范围";
  }
  if (type === "father" && anchor.fatherMemberId != null) return "父亲已存在";
  if (type === "mother" && anchor.motherMemberId != null) return "母亲已存在";
  if (type === "spouse" && findAnchorSpouseId(members, anchor.id) != null) return "配偶已存在";
  return null;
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

interface RelativeAnchor {
  generation: number;
  gender: string | null;
  role: string;
  /** 相对主账号的称谓 */
  relation: string;
}

/**
 * 推导新成员相对主账号（owner）的称谓，用于写入 family_members.relation。
 * 常见直系/旁系按称谓规则推导；罕见组合按辈分与性别给出近似称谓，之后可在成员管理中修改。
 */
export function deriveRelativeRelation(
  anchor: RelativeAnchor,
  type: RelativeType,
  newGender: string | null
): string {
  const isOwner = anchor.role === "owner";

  if (type === "father" || type === "mother") {
    const isFather = type === "father";
    if (isOwner) return isFather ? "父亲" : "母亲";
    switch (anchor.generation) {
      case 0:
        return isFather ? "父亲" : "母亲";
      case -1: {
        const maternal = anchor.relation === "母亲";
        if (isFather) return maternal ? "外祖父" : "祖父";
        return maternal ? "外祖母" : "祖母";
      }
      case 1: {
        if (anchor.relation === "儿子" || anchor.relation === "女儿") return "配偶";
        if (anchor.relation === "侄子" || anchor.relation === "侄女") {
          return isFather ? "兄弟" : "兄弟的配偶";
        }
        if (anchor.relation === "外甥" || anchor.relation === "外甥女") {
          return isFather ? "姐妹的配偶" : "姐妹";
        }
        if (anchor.relation === "孙子" || anchor.relation === "孙女") {
          return isFather ? "儿子" : "儿媳";
        }
        if (anchor.relation === "外孙" || anchor.relation === "外孙女") {
          return isFather ? "女婿" : "女儿";
        }
        return "配偶";
      }
      case 2: {
        if (anchor.relation === "孙子" || anchor.relation === "孙女") {
          return isFather ? "儿子" : "儿媳";
        }
        if (anchor.relation === "外孙" || anchor.relation === "外孙女") {
          return isFather ? "女婿" : "女儿";
        }
        return isFather ? "儿子" : "儿媳";
      }
      default:
        return isFather ? "父亲" : "母亲";
    }
  }

  if (type === "spouse") {
    if (isOwner) return "配偶";
    switch (anchor.generation) {
      case 0: {
        if (anchor.relation === "兄弟" || anchor.relation === "姐妹") {
          return `${anchor.relation}的配偶`;
        }
        if (anchor.relation === "配偶") return "配偶";
        return "姻亲";
      }
      case -1: {
        if (anchor.relation === "父亲") return "母亲";
        if (anchor.relation === "母亲") return "父亲";
        return pick(newGender, "父亲", "母亲", "父母的配偶");
      }
      case 1: {
        if (anchor.relation === "儿子") return "儿媳";
        if (anchor.relation === "女儿") return "女婿";
        return pick(newGender, "儿媳", "女婿", "子女的配偶");
      }
      case -2: {
        if (anchor.relation === "祖父") return "祖母";
        if (anchor.relation === "祖母") return "祖父";
        if (anchor.relation === "外祖父") return "外祖母";
        if (anchor.relation === "外祖母") return "外祖父";
        return pick(newGender, "祖父", "祖母", "祖辈配偶");
      }
      case 2:
        return pick(newGender, "孙女婿", "孙媳妇", "孙辈配偶");
      default:
        return "配偶";
    }
  }

  if (type === "brother" || type === "sister") {
    const siblingLabel = () =>
      pick(newGender, "兄弟", "姐妹", type === "brother" ? "兄弟" : "姐妹");
    if (isOwner) return siblingLabel();
    switch (anchor.generation) {
      case 0: {
        if (anchor.relation === "配偶") {
          return `配偶的${pick(newGender, "兄弟", "姐妹", "兄弟姐妹")}`;
        }
        return siblingLabel();
      }
      case -1: {
        if (anchor.relation === "母亲") {
          return pick(newGender, "舅舅", "姨妈", "母辈亲属");
        }
        return pick(newGender, "伯父", "姑姑", "父辈亲属");
      }
      case 1: {
        if (anchor.relation === "儿子" || anchor.relation === "女儿") {
          return pick(newGender, "儿子", "女儿", "子女");
        }
        if (anchor.relation === "侄子" || anchor.relation === "侄女") {
          return pick(newGender, "侄子", "侄女", "侄辈");
        }
        if (anchor.relation === "外甥" || anchor.relation === "外甥女") {
          return pick(newGender, "外甥", "外甥女", "外甥辈");
        }
        return pick(newGender, "儿子", "女儿", "子女");
      }
      case -2:
        return pick(newGender, "伯祖父", "伯祖母", "祖辈亲属");
      case 2: {
        if (
          anchor.relation === "外孙" ||
          anchor.relation === "外孙女" ||
          anchor.relation === "孙女"
        ) {
          if (anchor.relation === "外孙" || anchor.relation === "外孙女") {
            return pick(newGender, "外孙", "外孙女", "外孙辈");
          }
          return pick(newGender, "孙子", "孙女", "孙辈");
        }
        return pick(newGender, "孙子", "孙女", "孙辈");
      }
      default:
        return siblingLabel();
    }
  }

  // son / daughter：相对主账号为下一代或更低
  const isSon = type === "son";
  const directLabel = pick(newGender, "儿子", "女儿", isSon ? "儿子" : "女儿");
  if (isOwner) return directLabel;
  switch (anchor.generation) {
    case -2: {
      const maternal = anchor.relation.startsWith("外");
      if (maternal) return pick(newGender, "舅舅", "姨妈", "母辈亲属");
      return pick(newGender, "伯父", "姑姑", "父辈亲属");
    }
    case -1:
      return pick(newGender, "兄弟", "姐妹", isSon ? "兄弟" : "姐妹");
    case 0: {
      if (anchor.relation === "兄弟" || anchor.relation === "姐妹") {
        return pick(newGender, "侄子", "侄女", isSon ? "侄子" : "侄女");
      }
      return directLabel;
    }
    case 1: {
      if (anchor.relation === "女儿" || anchor.relation === "女婿") {
        return pick(newGender, "外孙", "外孙女", isSon ? "外孙" : "外孙女");
      }
      return pick(newGender, "孙子", "孙女", isSon ? "孙子" : "孙女");
    }
    default:
      return directLabel;
  }
}
