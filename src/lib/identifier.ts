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

/** 校验并归一化身份证号，不合法返回 null */
export function normalizeIdCard(raw: string): string | null {
  const s = raw.trim();
  return detectIdentifierType(s) === "idcard" ? s.toUpperCase() : null;
}

/** 校验并归一化手机号，不合法返回 null */
export function normalizePhone(raw: string): string | null {
  const s = raw.trim();
  return detectIdentifierType(s) === "phone" ? s : null;
}

/** 校验并归一化邮箱，不合法返回 null */
export function normalizeEmail(raw: string): string | null {
  const s = raw.trim();
  return detectIdentifierType(s) === "email" ? s.toLowerCase() : null;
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

export const IDENTIFIER_HINT = "身份证号 / 手机号 / 邮箱";
export const IDCARD_FORMAT_ERROR = "身份证号格式不正确，请填写 18 位有效身份证号";

export interface CredentialPair {
  hash: string;
  masked: string;
}

export interface ParsedCredentials {
  idcard: CredentialPair;
  phone: CredentialPair | null;
  email: CredentialPair | null;
}

export type ParseCredentialsResult =
  | { ok: true; value: ParsedCredentials }
  | { ok: false; error: string };

/** 解析账号的三类登录凭据：身份证号必填；手机号、邮箱可选，填写则校验格式 */
export function parseLoginCredentials(input: {
  idcard?: unknown;
  phone?: unknown;
  email?: unknown;
}): ParseCredentialsResult {
  const idcardRaw = typeof input.idcard === "string" ? input.idcard.trim() : "";
  if (!idcardRaw) return { ok: false, error: "请填写身份证号" };
  const idcard = normalizeIdCard(idcardRaw);
  if (!idcard) return { ok: false, error: IDCARD_FORMAT_ERROR };

  let phone: CredentialPair | null = null;
  const phoneRaw = typeof input.phone === "string" ? input.phone.trim() : "";
  if (phoneRaw) {
    const normalized = normalizePhone(phoneRaw);
    if (!normalized) return { ok: false, error: "手机号格式不正确" };
    phone = { hash: hashIdentifier(normalized), masked: maskIdentifier(normalized) };
  }

  let email: CredentialPair | null = null;
  const emailRaw = typeof input.email === "string" ? input.email.trim() : "";
  if (emailRaw) {
    const normalized = normalizeEmail(emailRaw);
    if (!normalized) return { ok: false, error: "邮箱格式不正确" };
    email = { hash: hashIdentifier(normalized), masked: maskIdentifier(normalized) };
  }

  return {
    ok: true,
    value: {
      idcard: { hash: hashIdentifier(idcard), masked: maskIdentifier(idcard) },
      phone,
      email,
    },
  };
}
