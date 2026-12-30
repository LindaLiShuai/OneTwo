import { createHash, timingSafeEqual } from "node:crypto";

export type SetupTokenMode = "configured" | "missing" | "none";

/**
 * configured：已设置 SETUP_TOKEN，初始化需填写令牌；
 * missing：生产环境未设置，拒绝初始化；
 * none：本地开发未设置，允许直接初始化。
 */
export function setupTokenMode(
  env: { SETUP_TOKEN?: string; NODE_ENV?: string } = process.env
): SetupTokenMode {
  if ((env.SETUP_TOKEN ?? "").trim().length > 0) return "configured";
  return env.NODE_ENV === "production" ? "missing" : "none";
}

export function isValidSetupToken(input: string, expected: string): boolean {
  const expectedTrimmed = expected.trim();
  if (!expectedTrimmed) return false;
  const a = createHash("sha256").update(input.trim()).digest();
  const b = createHash("sha256").update(expectedTrimmed).digest();
  return timingSafeEqual(a, b);
}
