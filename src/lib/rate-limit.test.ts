import { describe, expect, it } from "vitest";
import {
  FailureWindowLimiter,
  getLoginRateLimitKeys,
  hashRateLimitKey,
  parseClientIp,
  rateLimitMessage,
} from "./rate-limit";

describe("FailureWindowLimiter", () => {
  it("达到失败次数后拦截，并在窗口滑过后恢复", () => {
    let now = 1_000_000;
    const limiter = new FailureWindowLimiter({
      maxFailures: 3,
      windowMs: 60_000,
      now: () => now,
    });
    const key = "account-a";
    expect(limiter.check(key)).toEqual({ allowed: true, retryAfterMs: 0 });
    limiter.recordFailure(key);
    limiter.recordFailure(key);
    now += 10_000;
    limiter.recordFailure(key);

    const blocked = limiter.check(key);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBe(50_000);

    now += 49_999;
    expect(limiter.check(key).allowed).toBe(false);
    now += 1;
    expect(limiter.check(key)).toEqual({ allowed: true, retryAfterMs: 0 });
  });

  it("成功后可重置指定 key，不影响其他 key", () => {
    let now = 0;
    const limiter = new FailureWindowLimiter({
      maxFailures: 2,
      windowMs: 60_000,
      now: () => now,
    });
    limiter.recordFailure("a");
    limiter.recordFailure("a");
    limiter.recordFailure("b");
    limiter.recordFailure("b");
    expect(limiter.check("a").allowed).toBe(false);
    limiter.reset("a");
    expect(limiter.check("a").allowed).toBe(true);
    expect(limiter.check("b").allowed).toBe(false);
    now += 60_000;
    expect(limiter.check("b").allowed).toBe(true);
  });

  it("超过 key 数量上限时清理过期与最旧记录", () => {
    let now = 0;
    const limiter = new FailureWindowLimiter({
      maxFailures: 2,
      windowMs: 1_000,
      maxKeys: 2,
      now: () => now,
    });
    limiter.recordFailure("old");
    now = 500;
    limiter.recordFailure("new-1");
    now = 600;
    limiter.recordFailure("new-2");
    now = 1_100;
    limiter.recordFailure("new-3");
    expect(limiter.check("new-3").allowed).toBe(true);
    expect(limiter.check("new-2").allowed).toBe(true);
  });
});

describe("rate limit helpers", () => {
  it("hashRateLimitKey 输出固定长度摘要且不包含原文", () => {
    const digest = hashRateLimitKey("  User@Example.COM ");
    expect(digest).toHaveLength(64);
    expect(digest).not.toContain("example");
    expect(hashRateLimitKey("user@example.com")).toBe(digest);
  });

  it("parseClientIp 优先 x-real-ip，其次取最右侧合法 XFF", () => {
    const headers = (map: Record<string, string>) => ({
      get: (name: string) => map[name.toLowerCase()] ?? null,
    });
    expect(parseClientIp(headers({ "x-real-ip": "203.0.113.5" }))).toBe("203.0.113.5");
    expect(
      parseClientIp(
        headers({ "x-real-ip": "bad", "x-forwarded-for": "1.2.3.4, 203.0.113.9" })
      )
    ).toBe("203.0.113.9");
    expect(parseClientIp(headers({ "x-forwarded-for": "not-an-ip, 2001:db8::1" }))).toBe(
      "2001:db8::1"
    );
    expect(parseClientIp(headers({}))).toBe("unknown");
  });

  it("无法识别客户端 IP 时不启用 IP 维度限流", () => {
    const keys = getLoginRateLimitKeys("User@Example.COM", { get: () => null });
    expect(keys.ipKey).toBeNull();
    expect(keys.identifierKey).toBe(hashRateLimitKey("user@example.com"));
  });

  it("rateLimitMessage 至少显示 1 分钟", () => {
    expect(rateLimitMessage(1)).toBe("尝试次数过多，请约 1 分钟后再试");
    expect(rateLimitMessage(61_000)).toBe("尝试次数过多，请约 2 分钟后再试");
  });
});
