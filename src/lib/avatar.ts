import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { familyMembers, memberAvatars } from "@/db/schema";

export const AVATAR_MAX_BYTES = 100 * 1024;

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export interface ParsedAvatar {
  mime: string;
  dataBase64: string;
}

/** 校验 data URL 形式的小图：仅允许 JPG/PNG/WebP、解码后 ≤100KB、魔数与声明的 MIME 一致 */
export function parseAvatarDataUrl(input: string): ParsedAvatar | null {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(input.trim());
  if (!m) return null;
  const mime = m[1];
  const b64 = m[2];
  if (!ALLOWED_MIME.has(mime)) return null;
  const pad = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  const size = Math.floor((b64.length * 3) / 4) - pad;
  if (size <= 0 || size > AVATAR_MAX_BYTES) return null;
  const head = Buffer.from(b64.slice(0, 24), "base64");
  const magicOk =
    (mime === "image/jpeg" && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) ||
    (mime === "image/png" && head.length >= 8 && head.subarray(0, 8).equals(PNG_SIG)) ||
    (mime === "image/webp" &&
      head.length >= 12 &&
      head.subarray(0, 4).toString("latin1") === "RIFF" &&
      head.subarray(8, 12).toString("latin1") === "WEBP");
  if (!magicOk) return null;
  return { mime, dataBase64: b64 };
}

export const AVATAR_INVALID_ERROR = "头像图片无效或过大（需为 100KB 以内的 JPG/PNG/WebP）";

/**
 * 应用头像变更：undefined 保持不变；null 移除；data URL 字符串 校验并保存。
 * 校验失败时不会写入任何数据。
 */
export async function applyMemberAvatar(
  memberId: number,
  avatar: string | null | undefined
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (avatar === undefined) return { ok: true };
  const db = getDb();
  if (avatar === null) {
    await db.delete(memberAvatars).where(eq(memberAvatars.memberId, memberId));
    await db
      .update(familyMembers)
      .set({ avatarUpdatedAt: null })
      .where(eq(familyMembers.id, memberId));
    return { ok: true };
  }
  const parsed = parseAvatarDataUrl(avatar);
  if (!parsed) return { ok: false, error: AVATAR_INVALID_ERROR };
  const now = new Date();
  await db
    .insert(memberAvatars)
    .values({
      memberId,
      mime: parsed.mime,
      dataBase64: parsed.dataBase64,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: memberAvatars.memberId,
      set: { mime: parsed.mime, dataBase64: parsed.dataBase64, updatedAt: now },
    });
  await db
    .update(familyMembers)
    .set({ avatarUpdatedAt: now })
    .where(eq(familyMembers.id, memberId));
  return { ok: true };
}
