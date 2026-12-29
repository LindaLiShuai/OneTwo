import { and, eq, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { users, type User } from "@/db/schema";
import { detectIdentifierType, hashIdentifier } from "./identifier";

export interface CredentialHashes {
  idcardHash?: string | null;
  phoneHash?: string | null;
  emailHash?: string | null;
}

/** 检查身份证号 / 手机号 / 邮箱哈希是否已被其他账号占用 */
export async function findCredentialConflict(
  hashes: CredentialHashes,
  excludeUserId?: number
): Promise<string | null> {
  const db = getDb();
  const notSelf = excludeUserId != null ? ne(users.id, excludeUserId) : undefined;

  if (hashes.idcardHash) {
    const rows = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.idcardHash, hashes.idcardHash), notSelf))
      .limit(1);
    if (rows.length > 0) return "该身份证号已被其他账号使用";
  }
  if (hashes.phoneHash) {
    const rows = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.phoneHash, hashes.phoneHash), notSelf))
      .limit(1);
    if (rows.length > 0) return "该手机号已被其他账号使用";
  }
  if (hashes.emailHash) {
    const rows = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.emailHash, hashes.emailHash), notSelf))
      .limit(1);
    if (rows.length > 0) return "该邮箱已被其他账号使用";
  }
  return null;
}

/** 按输入类型自动匹配身份证号 / 手机号 / 邮箱哈希查找账号 */
export async function findUserByIdentifier(raw: string): Promise<User | null> {
  const type = detectIdentifierType(raw);
  if (!type) return null;
  const hash = hashIdentifier(raw);
  const column =
    type === "idcard"
      ? users.idcardHash
      : type === "phone"
        ? users.phoneHash
        : users.emailHash;
  const [user] = await getDb().select().from(users).where(eq(column, hash)).limit(1);
  return user ?? null;
}
