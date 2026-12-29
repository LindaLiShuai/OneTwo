import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  detectIdentifierType,
  hashIdentifier,
  maskIdentifier,
  normalizeEmail,
  normalizeIdCard,
  normalizeIdentifier,
  normalizePhone,
  parseLoginCredentials,
} from "./identifier";

// 11010519900307234 + 校验位 6
const VALID_IDCARD = "110105199003072346";
const VALID_IDCARD_LOWER_X = "11010519900307101x";
const VALID_IDCARD_X = "11010519900307101X";

describe("detectIdentifierType", () => {
  it("识别邮箱（忽略大小写与首尾空白）", () => {
    expect(detectIdentifierType("alice@qq.com")).toBe("email");
    expect(detectIdentifierType("  Alice@QQ.COM ")).toBe("email");
  });

  it("识别手机号", () => {
    expect(detectIdentifierType("13800138000")).toBe("phone");
    expect(detectIdentifierType(" 19912345678 ")).toBe("phone");
  });

  it("识别身份证号（校验码必须正确）", () => {
    expect(detectIdentifierType(VALID_IDCARD)).toBe("idcard");
    expect(detectIdentifierType(VALID_IDCARD_X)).toBe("idcard");
    expect(detectIdentifierType(VALID_IDCARD_LOWER_X)).toBe("idcard");
  });

  it("格式不正确返回 null", () => {
    expect(detectIdentifierType("")).toBeNull();
    expect(detectIdentifierType("   ")).toBeNull();
    expect(detectIdentifierType("not-an-account")).toBeNull();
    expect(detectIdentifierType("12800138000")).toBeNull(); // 第二位非 3-9
    expect(detectIdentifierType("1380013800")).toBeNull(); // 少一位
    expect(detectIdentifierType("alice@")).toBeNull();
    expect(detectIdentifierType("alice@qq")).toBeNull();
    expect(detectIdentifierType(`${"a".repeat(95)}@qq.com`)).toBeNull(); // 超过 100 字符
  });

  it("身份证校验码错误返回 null", () => {
    expect(detectIdentifierType("110105199003072345")).toBeNull(); // 校验位应为 6
    expect(detectIdentifierType("110105199013072346")).toBeNull(); // 月份 13 非法
  });
});

describe("normalizeIdentifier", () => {
  it("邮箱转小写", () => {
    expect(normalizeIdentifier("  Alice@QQ.COM ")).toBe("alice@qq.com");
  });

  it("手机号仅去空白", () => {
    expect(normalizeIdentifier(" 13800138000 ")).toBe("13800138000");
  });

  it("身份证 X 转大写", () => {
    expect(normalizeIdentifier(VALID_IDCARD_LOWER_X)).toBe(VALID_IDCARD_X);
  });

  it("无法识别时保留去空白原值", () => {
    expect(normalizeIdentifier("  abc  ")).toBe("abc");
  });
});

describe("maskIdentifier", () => {
  it("手机号保留前 3 后 4", () => {
    expect(maskIdentifier("13800138000")).toBe("138****8000");
  });

  it("身份证保留前 3 后 4，中间打码", () => {
    const masked = maskIdentifier(VALID_IDCARD);
    expect(masked.startsWith("110")).toBe(true);
    expect(masked.endsWith("2346")).toBe(true);
    expect(masked).toHaveLength(18);
    expect(masked).not.toContain("1990");
  });

  it("邮箱保留首字符与域名", () => {
    expect(maskIdentifier("alice@qq.com")).toBe("a***@qq.com");
  });

  it("兜底遮蔽", () => {
    expect(maskIdentifier("abcdef")).toBe("a***f");
    expect(maskIdentifier("ab")).toBe("**");
  });
});

describe("hashIdentifier", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_SECRET", "test-secret-a");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("同一账号哈希稳定且为 64 位十六进制", () => {
    const h = hashIdentifier("13800138000");
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(hashIdentifier(" 13800138000 ")).toBe(h);
  });

  it("归一化后等价：邮箱大小写、身份证 x/X 哈希一致", () => {
    expect(hashIdentifier("Alice@QQ.com")).toBe(hashIdentifier("alice@qq.com"));
    expect(hashIdentifier(VALID_IDCARD_LOWER_X)).toBe(hashIdentifier(VALID_IDCARD_X));
  });

  it("不同账号哈希不同", () => {
    expect(hashIdentifier("13800138000")).not.toBe(hashIdentifier("13800138001"));
    expect(hashIdentifier("13800138000")).not.toBe(hashIdentifier("alice@qq.com"));
  });

  it("密钥不同哈希不同", () => {
    const a = hashIdentifier("13800138000");
    vi.stubEnv("AUTH_SECRET", "test-secret-b");
    expect(hashIdentifier("13800138000")).not.toBe(a);
  });

  it("缺少 AUTH_SECRET 时抛错", () => {
    vi.stubEnv("AUTH_SECRET", "");
    expect(() => hashIdentifier("13800138000")).toThrow(/AUTH_SECRET/);
  });
});

describe("normalizeIdCard / normalizePhone / normalizeEmail", () => {
  it("合法值返回归一化结果", () => {
    expect(normalizeIdCard(` ${VALID_IDCARD_LOWER_X} `)).toBe(VALID_IDCARD_X);
    expect(normalizePhone(" 13800138000 ")).toBe("13800138000");
    expect(normalizeEmail(" Alice@QQ.COM ")).toBe("alice@qq.com");
  });

  it("非法值或类型不匹配返回 null", () => {
    expect(normalizeIdCard("13800138000")).toBeNull();
    expect(normalizeIdCard("110105199003072345")).toBeNull();
    expect(normalizePhone(VALID_IDCARD)).toBeNull();
    expect(normalizePhone("12800138000")).toBeNull();
    expect(normalizeEmail("13800138000")).toBeNull();
    expect(normalizeEmail("alice@qq")).toBeNull();
  });
});

describe("parseLoginCredentials", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_SECRET", "test-secret-a");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("身份证号必填且校验格式", () => {
    expect(parseLoginCredentials({ idcard: "" })).toEqual({ ok: false, error: "请填写身份证号" });
    expect(parseLoginCredentials({ idcard: "123" }).ok).toBe(false);
    const res = parseLoginCredentials({ idcard: VALID_IDCARD_LOWER_X });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.idcard.hash).toBe(hashIdentifier(VALID_IDCARD_X));
      expect(res.value.idcard.masked).toBe(maskIdentifier(VALID_IDCARD_X));
      expect(res.value.phone).toBeNull();
      expect(res.value.email).toBeNull();
    }
  });

  it("手机号与邮箱可选，填写则校验格式并分别哈希脱敏", () => {
    const res = parseLoginCredentials({
      idcard: VALID_IDCARD,
      phone: " 13800138000 ",
      email: "Alice@QQ.com",
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.phone).toEqual({
        hash: hashIdentifier("13800138000"),
        masked: "138****8000",
      });
      expect(res.value.email).toEqual({
        hash: hashIdentifier("alice@qq.com"),
        masked: "a***@qq.com",
      });
    }
    expect(parseLoginCredentials({ idcard: VALID_IDCARD, phone: "12345" }).ok).toBe(false);
    expect(parseLoginCredentials({ idcard: VALID_IDCARD, email: "bad@" }).ok).toBe(false);
  });

  it("空白手机号、邮箱视为未填写", () => {
    const res = parseLoginCredentials({
      idcard: VALID_IDCARD,
      phone: "   ",
      email: null,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.phone).toBeNull();
      expect(res.value.email).toBeNull();
    }
  });
});
