"use server";

import { revalidatePath } from "next/cache";
import { asc, eq, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { getDb } from "@/db";
import {
  familyMembers,
  memberAvatars,
  memberViewGrants,
  moduleGrants,
  pregnancies,
  users,
  type FamilyMember,
} from "@/db/schema";
import { findCredentialConflict } from "@/lib/account";
import { AVATAR_INVALID_ERROR, applyMemberAvatar, parseAvatarDataUrl } from "@/lib/avatar";
import { getFamilyMembers, requireViewer } from "@/lib/session";
import { isValidDateStr, todayStr } from "@/lib/dates";
import { parseLoginCredentials } from "@/lib/identifier";
import {
  FAMILY_MODULES,
  GENERATIONS,
  normalizeAccessSettings,
  permsForModule,
  type PermissionKey,
} from "@/lib/permissions";
import { parseGenderInput } from "@/lib/profile";
import { resolveBirthday } from "@/lib/birthday";
import { asGender } from "@/lib/kinship";
import {
  generalEnabledPermissions,
  normalizeEnabledMetrics,
  type GeneralMetricKey,
} from "@/lib/metrics";
import {
  deriveRelativeRelation,
  isRelativeType,
  relativeGeneration,
  relativeOption,
} from "@/lib/relatives";
import { findAnchorSpouseId, type TreeMemberNode } from "@/lib/tree";
import type {
  ActionResult,
  CreateRelativeInput,
  CreateRelativeResult,
  UpdateMemberInput,
  UpdateRecordSettingsInput,
} from "@/lib/action-types";

function normalizeParentId(raw: number | null | undefined): number | null {
  if (raw == null) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

type ParentCheckResult =
  | { ok: true; fatherMemberId: number | null; motherMemberId: number | null }
  | { ok: false; error: string };

/** 父母必须是上一辈分成员、父≠母、不能是本人（辈分严格递减，天然无环） */
async function validateParents(
  generation: number,
  fatherRaw: number | null | undefined,
  motherRaw: number | null | undefined,
  selfId: number | null
): Promise<ParentCheckResult> {
  const fatherMemberId = normalizeParentId(fatherRaw);
  const motherMemberId = normalizeParentId(motherRaw);
  if (fatherMemberId != null && motherMemberId != null && fatherMemberId === motherMemberId) {
    return { ok: false, error: "父亲和母亲不能是同一人" };
  }
  const db = getDb();
  for (const [label, id] of [
    ["父亲", fatherMemberId],
    ["母亲", motherMemberId],
  ] as const) {
    if (id == null) continue;
    if (selfId != null && id === selfId) {
      return { ok: false, error: `${label}不能选择本人` };
    }
    const [parent] = await db
      .select({ id: familyMembers.id, generation: familyMembers.generation })
      .from(familyMembers)
      .where(eq(familyMembers.id, id))
      .limit(1);
    if (!parent) return { ok: false, error: `选择的${label}不存在` };
    if (parent.generation !== generation - 1) {
      return { ok: false, error: `${label}必须是上一辈分的成员` };
    }
  }
  return { ok: true, fatherMemberId, motherMemberId };
}

/**
 * 以家族树中某成员为锚点添加直系/同辈亲属：
 * - 新成员仅创建账号与成员基础信息，默认不启用任何记录项目（之后在成员主页设置）
 * - 自动维护父母/配偶双向关联，并同步到共享父母或已有子女
 */
export async function createRelative(
  input: CreateRelativeInput
): Promise<CreateRelativeResult> {
  const viewer = await requireViewer();
  if (!viewer.isOwner) return { ok: false, error: "仅主账号可以添加成员" };

  const anchorId = Number(input.anchorMemberId);
  const type = input.relativeType;
  if (!Number.isInteger(anchorId) || anchorId <= 0 || !isRelativeType(type)) {
    return { ok: false, error: "亲属类型无效" };
  }

  const db = getDb();
  const [anchor] = await db
    .select()
    .from(familyMembers)
    .where(eq(familyMembers.id, anchorId))
    .limit(1);
  if (!anchor) return { ok: false, error: "被添加的成员不存在" };

  const generation = relativeGeneration(anchor.generation, type);
  if (generation == null) {
    return { ok: false, error: "超出可添加的辈分范围（祖辈至孙辈）" };
  }
  const opt = relativeOption(type);
  if (type === "father" && anchor.fatherMemberId != null) {
    return { ok: false, error: `「${anchor.name}」的父亲已存在` };
  }
  if (type === "mother" && anchor.motherMemberId != null) {
    return { ok: false, error: `「${anchor.name}」的母亲已存在` };
  }

  const name = (input.name ?? "").trim();
  const password = input.password ?? "";
  if (!name) return { ok: false, error: "请填写姓名" };
  if (name.length > 20) return { ok: false, error: "姓名过长（最多 20 字）" };
  const credResult = parseLoginCredentials({
    idcard: input.idcard,
    phone: input.phone,
    email: input.email,
  });
  if (!credResult.ok) return { ok: false, error: credResult.error };
  const creds = credResult.value;
  if (password.length < 8) return { ok: false, error: "初始密码至少 8 位" };

  const genderResult = parseGenderInput(input.gender);
  if (!genderResult.ok) return { ok: false, error: genderResult.error };
  const newGender = asGender(genderResult.value);
  const birthResult = resolveBirthday(
    {
      birthDate: input.birthDate,
      lunarBirthMonth: input.lunarBirthMonth,
      lunarBirthDay: input.lunarBirthDay,
      lunarBirthIsLeap: input.lunarBirthIsLeap,
    },
    todayStr(),
    input.idcard
  );
  if (!birthResult.ok) return { ok: false, error: birthResult.error };

  const avatarRaw = input.avatar;
  const parsedAvatar = typeof avatarRaw === "string" ? parseAvatarDataUrl(avatarRaw) : null;
  if (typeof avatarRaw === "string" && !parsedAvatar) {
    return { ok: false, error: AVATAR_INVALID_ERROR };
  }

  const conflict = await findCredentialConflict({
    idcardHash: creds.idcard.hash,
    phoneHash: creds.phone?.hash ?? null,
    emailHash: creds.email?.hash ?? null,
  });
  if (conflict) return { ok: false, error: conflict };

  const all = await getFamilyMembers();
  const nodes: TreeMemberNode[] = all.map((m) => ({
    id: m.id,
    relation: m.relation,
    generation: m.generation,
    gender: m.gender,
    role: m.role,
    fatherMemberId: m.fatherMemberId,
    motherMemberId: m.motherMemberId,
    spouseMemberId: m.spouseMemberId,
  }));

  if (type === "spouse" && findAnchorSpouseId(nodes, anchor.id) != null) {
    return { ok: false, error: `「${anchor.name}」已有配偶` };
  }

  const otherParentIdRaw = normalizeParentId(input.otherParentId);
  let otherParent: FamilyMember | null = null;
  if ((type === "son" || type === "daughter") && otherParentIdRaw != null) {
    if (otherParentIdRaw === anchor.id) {
      return { ok: false, error: "另一位家长不能是本人" };
    }
    const found = all.find((m) => m.id === otherParentIdRaw);
    if (!found) return { ok: false, error: "另一位家长不存在" };
    if (found.generation !== anchor.generation) {
      return { ok: false, error: "另一位家长必须与当前成员同辈" };
    }
    otherParent = found;
  }

  // 子女的父母槽位：按性别决定父亲/母亲，另一位家长优先取显式选择，否则取已有配偶
  let linkFatherId: number | null = null;
  let linkMotherId: number | null = null;
  if (type === "son" || type === "daughter") {
    const anchorSlot: "father" | "mother" =
      anchor.gender === "female" ? "mother" : "father";
    let coParent = otherParent;
    if (!coParent) {
      const spouseId = findAnchorSpouseId(nodes, anchor.id);
      if (spouseId != null) coParent = all.find((m) => m.id === spouseId) ?? null;
    }
    let coParentSlot: "father" | "mother" | null = null;
    if (coParent && coParent.id !== anchor.id) {
      const g = asGender(coParent.gender);
      const slot: "father" | "mother" =
        g === "female"
          ? "mother"
          : g === "male"
            ? "father"
            : anchorSlot === "father"
              ? "mother"
              : "father";
      if (slot !== anchorSlot) {
        coParentSlot = slot;
      } else if (otherParent) {
        return { ok: false, error: "另一位家长与当前成员不能同为父亲或同为母亲" };
      }
    }
    if (anchorSlot === "father") linkFatherId = anchor.id;
    else linkMotherId = anchor.id;
    if (coParent && coParentSlot === "father") linkFatherId = coParent.id;
    if (coParent && coParentSlot === "mother") linkMotherId = coParent.id;
  }

  const sharedFatherId =
    type === "brother" || type === "sister" ? anchor.fatherMemberId : null;
  const sharedMotherId =
    type === "brother" || type === "sister" ? anchor.motherMemberId : null;
  const newFatherId =
    type === "father" || type === "mother" ? null : sharedFatherId ?? linkFatherId;
  const newMotherId =
    type === "father" || type === "mother" ? null : sharedMotherId ?? linkMotherId;

  // 添加父母：回填锚点，以及共享另一位家长且该槽位为空的同辈成员（兄弟姐妹）
  const parentLinkTargets: number[] = [];
  if (type === "father" || type === "mother") {
    const otherParentOfAnchor =
      type === "father" ? anchor.motherMemberId : anchor.fatherMemberId;
    parentLinkTargets.push(anchor.id);
    if (otherParentOfAnchor != null) {
      for (const m of all) {
        if (m.id === anchor.id || m.generation !== anchor.generation) continue;
        const sharesOther =
          type === "father"
            ? m.motherMemberId === otherParentOfAnchor
            : m.fatherMemberId === otherParentOfAnchor;
        const slotEmpty =
          type === "father" ? m.fatherMemberId == null : m.motherMemberId == null;
        if (sharesOther && slotEmpty) parentLinkTargets.push(m.id);
      }
    }
  }

  // 添加配偶：为锚点已有但缺少该方父母的子女补齐父亲/母亲
  const spouseChildTargets: { id: number; slot: "father" | "mother" }[] = [];
  if (type === "spouse" && newGender) {
    for (const m of all) {
      if (m.generation !== anchor.generation + 1) continue;
      if (
        newGender === "male" &&
        m.fatherMemberId == null &&
        m.motherMemberId === anchor.id
      ) {
        spouseChildTargets.push({ id: m.id, slot: "father" });
      } else if (
        newGender === "female" &&
        m.motherMemberId == null &&
        m.fatherMemberId === anchor.id
      ) {
        spouseChildTargets.push({ id: m.id, slot: "mother" });
      }
    }
  }

  const relation = deriveRelativeRelation(
    {
      generation: anchor.generation,
      gender: anchor.gender,
      role: anchor.role,
      relation: anchor.relation,
    },
    type,
    genderResult.value
  );

  const passwordHash = await bcrypt.hash(password, 10);
  const avatarNow = new Date();
  let newMemberId = 0;

  await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({
        idcardHash: creds.idcard.hash,
        idcardMasked: creds.idcard.masked,
        phoneHash: creds.phone?.hash ?? null,
        phoneMasked: creds.phone?.masked ?? null,
        emailHash: creds.email?.hash ?? null,
        emailMasked: creds.email?.masked ?? null,
        passwordHash,
        displayName: name,
      })
      .returning();

    const [member] = await tx
      .insert(familyMembers)
      .values({
        userId: user.id,
        name,
        relation,
        generation,
        module: "general",
        enabledMetrics: [],
        role: "member",
        gender: genderResult.value,
        ...birthResult.value,
        avatarUpdatedAt: parsedAvatar ? avatarNow : null,
        fatherMemberId: newFatherId,
        motherMemberId: newMotherId,
        spouseMemberId: type === "spouse" ? anchor.id : null,
      })
      .returning();
    newMemberId = member.id;

    if (parsedAvatar) {
      await tx.insert(memberAvatars).values({
        memberId: member.id,
        mime: parsedAvatar.mime,
        dataBase64: parsedAvatar.dataBase64,
        updatedAt: avatarNow,
      });
    }

    if (type === "father" || type === "mother") {
      const patch =
        type === "father"
          ? { fatherMemberId: member.id }
          : { motherMemberId: member.id };
      for (const id of parentLinkTargets) {
        await tx.update(familyMembers).set(patch).where(eq(familyMembers.id, id));
      }
    } else if (type === "spouse") {
      await tx
        .update(familyMembers)
        .set({ spouseMemberId: member.id })
        .where(eq(familyMembers.id, anchor.id));
      for (const c of spouseChildTargets) {
        const patch =
          c.slot === "father"
            ? { fatherMemberId: member.id }
            : { motherMemberId: member.id };
        await tx.update(familyMembers).set(patch).where(eq(familyMembers.id, c.id));
      }
    }
  });

  revalidatePath("/", "layout");
  return {
    ok: true,
    memberId: newMemberId,
    message: `已添加${opt.label}「${name}」，可点击卡片进入 TA 的成员主页设置记录项目`,
  };
}

export async function updateMember(
  memberId: number,
  input: UpdateMemberInput
): Promise<ActionResult> {
  const viewer = await requireViewer();
  if (!viewer.isOwner) return { ok: false, error: "仅主账号可以管理成员" };
  const name = (input.name ?? "").trim();
  const relation = (input.relation ?? "").trim() || "其他";
  const generation = Number(input.generation);
  if (!name) return { ok: false, error: "请填写称呼" };
  if (name.length > 20) return { ok: false, error: "称呼过长（最多 20 字）" };
  if (relation.length > 20) return { ok: false, error: "关系过长" };
  if (!(GENERATIONS as readonly number[]).includes(generation)) {
    return { ok: false, error: "辈分无效" };
  }
  const genderResult = parseGenderInput(input.gender);
  if (!genderResult.ok) return { ok: false, error: genderResult.error };
  const birthResult = resolveBirthday(
    {
      birthDate: input.birthDate,
      lunarBirthMonth: input.lunarBirthMonth,
      lunarBirthDay: input.lunarBirthDay,
      lunarBirthIsLeap: input.lunarBirthIsLeap,
    },
    todayStr()
  );
  if (!birthResult.ok) return { ok: false, error: birthResult.error };
  if (typeof input.avatar === "string" && !parseAvatarDataUrl(input.avatar)) {
    return { ok: false, error: AVATAR_INVALID_ERROR };
  }

  const db = getDb();
  const [target] = await db
    .select()
    .from(familyMembers)
    .where(eq(familyMembers.id, memberId))
    .limit(1);
  if (!target) return { ok: false, error: "成员不存在" };
  const parents = await validateParents(
    generation,
    input.fatherMemberId,
    input.motherMemberId,
    memberId
  );
  if (!parents.ok) return { ok: false, error: parents.error };
  await db
    .update(familyMembers)
    .set({
      name,
      relation,
      generation,
      gender: genderResult.value,
      ...birthResult.value,
      fatherMemberId: parents.fatherMemberId,
      motherMemberId: parents.motherMemberId,
    })
    .where(eq(familyMembers.id, memberId));
  await db.update(users).set({ displayName: name }).where(eq(users.id, target.userId));
  await applyMemberAvatar(memberId, input.avatar);
  revalidatePath("/", "layout");
  return { ok: true, message: "成员信息已保存" };
}

export async function resetMemberPassword(
  memberId: number,
  newPassword: string
): Promise<ActionResult> {
  const viewer = await requireViewer();
  if (!viewer.isOwner) return { ok: false, error: "仅主账号可以重置成员密码" };
  if ((newPassword ?? "").length < 8) return { ok: false, error: "新密码至少 8 位" };
  const db = getDb();
  const [target] = await db
    .select()
    .from(familyMembers)
    .where(eq(familyMembers.id, memberId))
    .limit(1);
  if (!target) return { ok: false, error: "成员不存在" };
  const hash = await bcrypt.hash(newPassword, 10);
  await db
    .update(users)
    .set({ passwordHash: hash, sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(eq(users.id, target.userId));
  return { ok: true, message: "密码已重置，该成员需重新登录" };
}

export async function removeMember(memberId: number): Promise<ActionResult> {
  const viewer = await requireViewer();
  if (!viewer.isOwner) return { ok: false, error: "仅主账号可以移除成员" };
  const db = getDb();
  const [target] = await db
    .select()
    .from(familyMembers)
    .where(eq(familyMembers.id, memberId))
    .limit(1);
  if (!target) return { ok: false, error: "成员不存在" };
  if (target.role === "owner") return { ok: false, error: "不能移除主账号" };
  // 删除账号会级联删除成员、代记授权、孕期档案及全部记录
  await db.delete(users).where(eq(users.id, target.userId));
  revalidatePath("/", "layout");
  return { ok: true, message: `已移除成员「${target.name}」` };
}

/**
 * 成员数据所有者本人或主账号设置记录项目、可见权限与代记权限：
 * - 条目标记随记录项目联动，仅可为已启用项目对应的权限项授权
 * - 可写自动包含可见：所有代记人都会并入可见名单
 * - 历史数据保留，停用项目只是不再展示与接收新记录
 */
export async function updateRecordSettings(
  targetMemberId: number,
  input: UpdateRecordSettingsInput
): Promise<ActionResult> {
  const viewer = await requireViewer();
  const db = getDb();
  const targetId = Number(targetMemberId);
  const [target] = await db
    .select()
    .from(familyMembers)
    .where(eq(familyMembers.id, targetId))
    .limit(1);
  if (!target) return { ok: false, error: "成员不存在" };
  if (!viewer.isOwner && viewer.member.id !== target.id) {
    return { ok: false, error: "只有成员本人或主账号可以设置记录项目与权限" };
  }

  const mod = input.module;
  if (!(FAMILY_MODULES as readonly string[]).includes(mod)) {
    return { ok: false, error: "记录类型无效" };
  }

  let enabledMetrics: GeneralMetricKey[] = [];
  let lmpDate: string | null = null;
  let nickname = "宝宝";
  if (mod === "general") {
    enabledMetrics = normalizeEnabledMetrics(input.enabledMetrics);
    if (enabledMetrics.length === 0) {
      return { ok: false, error: "请至少选择一项需要记录的项目" };
    }
  } else {
    lmpDate = (input.lmpDate ?? "").trim();
    nickname = (input.nickname ?? "").trim() || "宝宝";
    if (!isValidDateStr(lmpDate)) return { ok: false, error: "请填写有效的末次月经日期" };
    if (lmpDate > todayStr()) return { ok: false, error: "末次月经日期不能晚于今天" };
    if (nickname.length > 20) return { ok: false, error: "宝宝小名过长（最多 20 字）" };
  }

  const members = await getFamilyMembers();
  const validUserIds = new Set(
    members.filter((m) => m.id !== target.id).map((m) => m.userId)
  );
  const allowedPerms: PermissionKey[] =
    mod === "pregnancy"
      ? permsForModule("pregnancy").map((p) => p.key)
      : generalEnabledPermissions(enabledMetrics);
  const { viewers, grants } = normalizeAccessSettings(
    { viewers: input.viewers, grants: input.grants },
    validUserIds,
    allowedPerms
  );

  await db.transaction(async (tx) => {
    let pregnancyId = target.pregnancyId;
    if (mod === "pregnancy" && lmpDate) {
      let existing = null;
      if (pregnancyId != null) {
        const rows = await tx
          .select()
          .from(pregnancies)
          .where(eq(pregnancies.id, pregnancyId))
          .limit(1);
        existing = rows[0] ?? null;
      }
      if (!existing) {
        const rows = await tx
          .select()
          .from(pregnancies)
          .where(eq(pregnancies.userId, target.userId))
          .orderBy(asc(pregnancies.id))
          .limit(1);
        existing = rows[0] ?? null;
      }
      if (existing) {
        await tx
          .update(pregnancies)
          .set({ nickname, lmpDate })
          .where(eq(pregnancies.id, existing.id));
        pregnancyId = existing.id;
      } else {
        const [created] = await tx
          .insert(pregnancies)
          .values({ userId: target.userId, nickname, lmpDate })
          .returning();
        pregnancyId = created.id;
      }
    }

    await tx
      .update(familyMembers)
      .set({
        module: mod,
        enabledMetrics: mod === "general" ? enabledMetrics : [],
        ...(mod === "pregnancy" ? { pregnancyId } : {}),
      })
      .where(eq(familyMembers.id, target.id));

    await tx
      .delete(moduleGrants)
      .where(eq(moduleGrants.targetMemberId, target.id));
    await tx
      .delete(memberViewGrants)
      .where(eq(memberViewGrants.targetMemberId, target.id));
    const rows = Object.entries(grants).flatMap(([perm, userIds]) =>
      userIds.map((uid) => ({
        targetMemberId: target.id,
        granteeUserId: uid,
        module: perm,
      }))
    );
    if (rows.length > 0) {
      await tx.insert(moduleGrants).values(rows).onConflictDoNothing();
    }
    if (viewers.length > 0) {
      await tx
        .insert(memberViewGrants)
        .values(
          viewers.map((uid) => ({
            targetMemberId: target.id,
            granteeUserId: uid,
          }))
        )
        .onConflictDoNothing();
    }
  });

  revalidatePath("/", "layout");
  return { ok: true, message: "记录与权限已保存" };
}
