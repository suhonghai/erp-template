import { describe, it, expect } from "vitest";
import {
  isExternal,
  isPassword,
  isString,
  isArray,
  isPhone,
} from "@/utils/validate";

describe("validate.isPassword", () => {
  it("少于 8 位一律不通过", () => {
    expect(isPassword("")).toBe(false);
    expect(isPassword("a1!")).toBe(false);
    expect(isPassword("a1!bc")).toBe(false); // 5 位
    expect(isPassword("a1!bcde")).toBe(false); // 7 位
  });

  it("≥8 位但只有 2 种字符类型不通过", () => {
    // 只有小写 + 数字
    expect(isPassword("abcdef12")).toBe(false);
    // 只有小写 + 符号
    expect(isPassword("abcdefg!")).toBe(false);
    // 只有大写 + 数字
    expect(isPassword("ABCDEF12")).toBe(false);
  });

  it("≥8 位且 ≥3 种字符类型通过", () => {
    expect(isPassword("abcdefg1")).toBe(false); // 8 位但只有 2 类
    expect(isPassword("abcdefg1A")).toBe(true); // 小写 + 数字 + 大写
    expect(isPassword("abcdefg1!")).toBe(true); // 小写 + 数字 + 符号
    expect(isPassword("ABCDEFG1!")).toBe(true); // 大写 + 数字 + 符号
    expect(isPassword("abcdefgA!")).toBe(true); // 小写 + 大写 + 符号
  });

  it("正好 8 位且 3 类字符通过（边界）", () => {
    expect(isPassword("abcd1!Ax")).toBe(true);
  });

  it("★ 与后端 PasswordPolicyValidator 一致：8 位 + 3 类字符（回归）", () => {
    // 上游模板这里只判 6 位，前端放行、后端拒绝 —— 用户点了才知道不合规
    expect(isPassword("abc12!")).toBe(false); // 6 位，后端拒绝
    expect(isPassword("abc12!x")).toBe(false); // 7 位 → 仍应为 false
    expect(isPassword("abc12!xy")).toBe(true); // 8 位 + 3 类 → 通过
  });

  it("非字符串输入不抛异常", () => {
    expect(isPassword(undefined as any)).toBe(false);
    expect(isPassword(null as any)).toBe(false);
  });
});

describe("validate.isPhone", () => {
  it("接受 11 位 1 开头的手机号", () => {
    expect(isPhone("13800138000")).toBe(true);
    expect(isPhone("19912345678")).toBe(true);
  });

  it("拒绝位数不对 / 开头不对 / 含非数字", () => {
    expect(isPhone("1380013800")).toBe(false); // 10 位
    expect(isPhone("138001380000")).toBe(false); // 12 位
    expect(isPhone("23800138000")).toBe(false); // 2 开头
    expect(isPhone("1380013800a")).toBe(false);
    expect(isPhone("")).toBe(false);
  });
});

describe("validate.isExternal", () => {
  it("识别外链协议", () => {
    expect(isExternal("https://example.com")).toBe(true);
    expect(isExternal("http://example.com")).toBe(true);
    expect(isExternal("mailto:a@b.com")).toBe(true);
    expect(isExternal("tel:13800138000")).toBe(true);
  });

  it("内部路径不是外链", () => {
    expect(isExternal("/system/user")).toBe(false);
    expect(isExternal("system/user")).toBe(false);
    expect(isExternal("")).toBe(false);
  });
});

describe("validate.isString / isArray", () => {
  it("isString 识别字符串与 String 包装对象", () => {
    expect(isString("a")).toBe(true);
    expect(isString(new String("a"))).toBe(true);
    expect(isString(1)).toBe(false);
    expect(isString(null)).toBe(false);
    expect(isString(undefined)).toBe(false);
  });

  it("isArray 只对数组为真", () => {
    expect(isArray([])).toBe(true);
    expect(isArray([1, 2])).toBe(true);
    expect(isArray({})).toBe(false);
    expect(isArray("a")).toBe(false);
    expect(isArray(null)).toBe(false);
  });
});
