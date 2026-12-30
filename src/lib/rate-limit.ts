import { createHash } from "node:crypto";

export const LOGIN_ACCOUNT_LIMIT = { maxFailures: 5, windowMs: 15 * 60 * 1000 } as const;
export const LOGIN_IP_LIMIT = { maxFailures: 20, windowMs: 15 * 60 * 1000 } as const;

export interface LimitCheck {
  allowed: boolean;
  retryAfterMs: number;
}

interface LimiterOptions {
  readonly maxFailures: number;
  readonly windowMs: number;
  readonly maxKeys?: number;
  readonly now?: () => number;
}

/** 滑动窗口失败计数器：超过阈值后封锁，直到最早的失败记录移出窗口 */
export class FailureWindowLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly maxFailures: number;
  private readonly windowMs: number;
  private readonly maxKeys: number;
  private readonly now: () => number;

  constructor(options: LimiterOptions) {
    this.maxFailures = options.maxFailures;
    this.windowMs = options.windowMs;
    this.maxKeys = options.maxKeys ?? 5000;
    this.now = options.now ?? Date.now;
  }

  check(key: string): LimitCheck {
    const now = this.now();
    const recent = this.recentHits(key, now);
    if (recent.length < this.maxFailures) return { allowed: true, retryAfterMs: 0 };
    const retryAfterMs = Math.max(0, recent[0] + this.windowMs - now);
    return { allowed: false, retryAfterMs };
  }

  recordFailure(key: string): void {
    const now = this.now();
    const recent = this.recentHits(key, now);
    recent.push(now);
    if (recent.length > this.maxFailures) {
      recent.splice(0, recent.length - this.maxFailures);
    }
    this.hits.delete(key);
    this.hits.set(key, recent);
    this.prune(now);
  }

  reset(key: string): void {
    this.hits.delete(key);
  }

  private recentHits(key: string, now: number): number[] {
    const list = this.hits.get(key);
    if (!list) return [];
    const cutoff = now - this.windowMs;
    const recent = list.filter((t) => t > cutoff);
    if (recent.length === 0) {
      this.hits.delete(key);
    } else if (recent.length !== list.length) {
      this.hits.delete(key);
      this.hits.set(key, recent);
    }
    return recent;
  }

  private prune(now: number): void {
    if (this.hits.size <= this.maxKeys) return;
    const cutoff = now - this.windowMs;
    for (const [key, list] of this.hits) {
      if (list.every((t) => t <= cutoff)) this.hits.delete(key);
    }
    while (this.hits.size > this.maxKeys) {
      const oldest = this.hits.keys().next().value;
      if (oldest === undefined) break;
      this.hits.delete(oldest);
    }
  }
}

interface LoginLimiterState {
  accounts: FailureWindowLimiter;
  ips: FailureWindowLimiter;
}

const globalForRateLimit = globalThis as typeof globalThis & {
  __ptLoginRateLimiters?: LoginLimiterState;
};

export function getLoginLimiters(): LoginLimiterState {
  if (!globalForRateLimit.__ptLoginRateLimiters) {
    globalForRateLimit.__ptLoginRateLimiters = {
      accounts: new FailureWindowLimiter(LOGIN_ACCOUNT_LIMIT),
      ips: new FailureWindowLimiter(LOGIN_IP_LIMIT),
    };
  }
  return globalForRateLimit.__ptLoginRateLimiters;
}

/** 限流内存键只保存 SHA-256 摘要，避免明文账号或 IP 长时间驻留内存 */
export function hashRateLimitKey(value: string): string {
  return createHash("sha256").update(value.trim().toLowerCase()).digest("hex");
}

export interface RequestHeaderReader {
  get(name: string): string | null;
}

const IPV4_RE = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const IPV6_CHARS_RE = /^[0-9a-fA-F:.]{2,45}$/;

function isPlausibleIp(value: string): boolean {
  if (IPV4_RE.test(value)) {
    return value.split(".").every((part) => Number(part) <= 255);
  }
  return value.includes(":") && IPV6_CHARS_RE.test(value);
}

/** 取客户端 IP：优先 x-real-ip，其次 x-forwarded-for 最右侧可信条目，非法则记 unknown */
export function parseClientIp(headers: RequestHeaderReader): string {
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp && isPlausibleIp(realIp)) return realIp;
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i--) {
      if (isPlausibleIp(parts[i])) return parts[i];
    }
  }
  return "unknown";
}

export function getLoginRateLimitKeys(
  identifierRaw: string,
  headers: RequestHeaderReader
): { identifierKey: string; ipKey: string | null } {
  const ip = parseClientIp(headers);
  return {
    identifierKey: hashRateLimitKey(identifierRaw),
    ipKey: ip === "unknown" ? null : hashRateLimitKey(ip),
  };
}

export function checkLoginRateLimit(
  identifierKey: string,
  ipKey: string | null
): LimitCheck {
  const { accounts, ips } = getLoginLimiters();
  const account = accounts.check(identifierKey);
  const ip = ipKey ? ips.check(ipKey) : { allowed: true, retryAfterMs: 0 };
  if (account.allowed && ip.allowed) return { allowed: true, retryAfterMs: 0 };
  return { allowed: false, retryAfterMs: Math.max(account.retryAfterMs, ip.retryAfterMs) };
}

export function recordLoginFailure(identifierKey: string, ipKey: string | null): void {
  const { accounts, ips } = getLoginLimiters();
  accounts.recordFailure(identifierKey);
  if (ipKey) ips.recordFailure(ipKey);
}

export function clearLoginFailures(identifierKey: string): void {
  getLoginLimiters().accounts.reset(identifierKey);
}

export function rateLimitMessage(retryAfterMs: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterMs / 60_000));
  return `尝试次数过多，请约 ${minutes} 分钟后再试`;
}
