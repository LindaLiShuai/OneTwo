import { createHmac } from "node:crypto";

export type IdentifierType = "email" | "phone" | "idcard";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^1[3-9]\d{9}$/;
const IDCARD_RE = /^[1-9]\d{5}(19|20)\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\d{3}[\dXx]$/;
const IDCARD_WEIGHTS = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2];
const IDCARD_CHECK = "10X98765432";

function isValidIdCard(s: string): boolean {
  const upper = s.toUpperCase();
  if (!IDCARD_RE.test(upper)) return false;
  let sum = 0;
  for (let i = 0; i < 17; i++) sum += Number(upper[i]) * IDCARD_WEIGHTS[i];
  return IDCARD_CHECK[sum % 11] === upper[17];
}

export function detectIdentifierType(raw: string): IdentifierType | null {
  const s = raw.trim();
  if (!s) return null;
  if (s.includes("@")) return EMAIL_RE.test(s) && s.length <= 100 ? "email" : null;
  if (PHONE_RE.test(s)) return "phone";
  if (isValidIdCard(s)) return "idcard";
  return null;
}

/** 归一化：去掉首尾空白；邮箱转小写；身份证 X 转大写 */
export function normalizeIdentifier(raw: string): string {
  const s = raw.trim();
  const type = detectIdentifierType(s);
  if (type === "email") return s.toLowerCase();
  if (type === "idcard") return s.toUpperCase();
  return s;
}

/** HMAC-SHA256(AUTH_SECRET, 归一化标识)，数据库中只存此哈希 */
export function hashIdentifier(raw: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("缺少 AUTH_SECRET 环境变量，请在 .env.local 中配置");
  }
  return createHmac("sha256", secret).update(normalizeIdentifier(raw)).digest("hex");
}

/** 脱敏显示：手机 138****1234；身份证 110***********123X；邮箱 a***@qq.com */
export function maskIdentifier(raw: string): string {
  const s = raw.trim();
  const type = detectIdentifierType(s);
  if (type === "phone") return `${s.slice(0, 3)}****${s.slice(7)}`;
  if (type === "idcard") {
    const upper = s.toUpperCase();
    return `${upper.slice(0, 3)}${"*".repeat(upper.length - 7)}${upper.slice(-4)}`;
  }
  if (type === "email") {
    const [local, domain] = s.split("@");
    return `${local.slice(0, 1)}***@${domain}`;
  }
  if (s.length <= 2) return "*".repeat(s.length);
  return `${s.slice(0, 1)}***${s.slice(-1)}`;
}

export const IDENTIFIER_HINT = "手机号 / 身份证号 / 邮箱";
