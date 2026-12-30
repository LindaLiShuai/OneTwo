import { describe, expect, it } from "vitest";
import { isValidSetupToken, setupTokenMode } from "./setup-token";

describe("setupTokenMode", () => {
  it("配置了 SETUP_TOKEN 时要求令牌", () => {
    expect(setupTokenMode({ SETUP_TOKEN: "secret", NODE_ENV: "production" })).toBe("configured");
    expect(setupTokenMode({ SETUP_TOKEN: "secret", NODE_ENV: "development" })).toBe("configured");
  });

  it("生产环境未配置时 fail-closed", () => {
    expect(setupTokenMode({ NODE_ENV: "production" })).toBe("missing");
    expect(setupTokenMode({ SETUP_TOKEN: "   ", NODE_ENV: "production" })).toBe("missing");
  });

  it("本地开发未配置时允许直接初始化", () => {
    expect(setupTokenMode({ NODE_ENV: "development" })).toBe("none");
    expect(setupTokenMode({})).toBe("none");
  });
});

describe("isValidSetupToken", () => {
  it("令牌一致返回 true，空白容忍首尾空格", () => {
    expect(isValidSetupToken("my-setup-token", "my-setup-token")).toBe(true);
    expect(isValidSetupToken("  my-setup-token  ", "my-setup-token")).toBe(true);
  });

  it("令牌不一致或服务端未配置返回 false", () => {
    expect(isValidSetupToken("wrong", "my-setup-token")).toBe(false);
    expect(isValidSetupToken("", "my-setup-token")).toBe(false);
    expect(isValidSetupToken("", "")).toBe(false);
    expect(isValidSetupToken("anything", "   ")).toBe(false);
  });
});
