import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "pt_session";
const SESSION_DAYS = 30;

function secretKey() {
  const s = process.env.AUTH_SECRET;
  if (!s) {
    throw new Error("缺少 AUTH_SECRET 环境变量，请在 .env.local 中配置");
  }
  return new TextEncoder().encode(s);
}

export interface SessionTokenPayload {
  userId: number;
  sessionVersion: number;
}

export async function signSession(userId: number, sessionVersion: number): Promise<string> {
  return new SignJWT({ uid: userId, sv: sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secretKey());
}

export async function verifySessionToken(token: string): Promise<SessionTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (typeof payload.uid !== "number" || typeof payload.sv !== "number") return null;
    if (!Number.isInteger(payload.uid) || !Number.isInteger(payload.sv) || payload.sv < 0) {
      return null;
    }
    return { userId: payload.uid, sessionVersion: payload.sv };
  } catch {
    return null;
  }
}

export function sessionCookieOptions() {
  const secure =
    process.env.COOKIE_SECURE !== undefined
      ? process.env.COOKIE_SECURE === "true"
      : process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure,
    maxAge: SESSION_DAYS * 24 * 3600,
  };
}
