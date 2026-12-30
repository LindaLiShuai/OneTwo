import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SignJWT } from "jose";
import { signSession, verifySessionToken } from "./auth";

const TEST_SECRET = "test-secret-for-session-version-unit-tests-0123456789";

describe("session token", () => {
  let previousSecret: string | undefined;

  beforeEach(() => {
    previousSecret = process.env.AUTH_SECRET;
    process.env.AUTH_SECRET = TEST_SECRET;
  });

  afterEach(() => {
    if (previousSecret === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = previousSecret;
  });

  it("签发并校验包含用户 id 与会话版本", async () => {
    const token = await signSession(7, 3);
    expect(await verifySessionToken(token)).toEqual({ userId: 7, sessionVersion: 3 });
  });

  it("拒绝缺少会话版本字段的旧令牌", async () => {
    const legacy = await new SignJWT({ uid: 7 })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(TEST_SECRET));
    expect(await verifySessionToken(legacy)).toBeNull();
  });

  it("拒绝非法会话版本值", async () => {
    const bad = await new SignJWT({ uid: 7, sv: -1 })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(TEST_SECRET));
    expect(await verifySessionToken(bad)).toBeNull();
  });
});
