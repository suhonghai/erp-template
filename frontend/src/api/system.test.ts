import { describe, it, expect } from "vitest";
import { toPageParams, num } from "@/api/system";

describe("api/system.toPageParams —— 分页换算", () => {
  it("★ 前端 1-based 页码 → 后端 0-based 页码", () => {
    // 前端 el-pagination 第 1 页 → 后端 PageRequest.of(0, size)
    expect(toPageParams({ page: 1, size: 10 }).page).toBe(0);
    expect(toPageParams({ page: 2, size: 10 }).page).toBe(1);
    expect(toPageParams({ page: 3, size: 20 }).page).toBe(2);
    expect(toPageParams({ page: 100, size: 50 }).page).toBe(99);
  });

  it("页码缺省或非法时回落到第 1 页（后端 page=0）", () => {
    expect(toPageParams({}).page).toBe(0);
    expect(toPageParams({ page: undefined }).page).toBe(0);
    expect(toPageParams({ page: null }).page).toBe(0);
    expect(toPageParams({ page: 0 }).page).toBe(0); // 不会变成 -1
    expect(toPageParams({ page: -5 }).page).toBe(0);
    expect(toPageParams({ page: "abc" }).page).toBe(0);
  });

  it("size 缺省或非法时回落到 10", () => {
    expect(toPageParams({}).size).toBe(10);
    expect(toPageParams({ size: undefined }).size).toBe(10);
    expect(toPageParams({ size: 0 }).size).toBe(10);
    expect(toPageParams({ size: "abc" }).size).toBe(10);
    expect(toPageParams({ size: 25 }).size).toBe(25);
    expect(toPageParams({ size: "50" }).size).toBe(50);
  });

  it("过滤掉 undefined / null / 空串的查询条件", () => {
    const query = toPageParams({
      page: 1,
      size: 10,
      search: "",
      status: undefined,
      role: null,
      keyword: "abc",
    });
    expect(query).toEqual({ page: 0, size: 10, keyword: "abc" });
    expect("search" in query).toBe(false);
    expect("status" in query).toBe(false);
    expect("role" in query).toBe(false);
  });

  it("★ 保留值为 0 / false 的查询条件（不能被当成空值丢掉）", () => {
    const query = toPageParams({
      page: 1,
      size: 10,
      orderNum: 0,
      enabled: false,
    });
    expect(query.orderNum).toBe(0);
    expect(query.enabled).toBe(false);
  });

  it("不修改传入的原始参数对象", () => {
    const params = { page: 2, size: 10, search: "x" };
    toPageParams(params);
    expect(params).toEqual({ page: 2, size: 10, search: "x" });
  });

  it("参数整体为空不抛异常", () => {
    expect(toPageParams(null as any)).toEqual({ page: 0, size: 10 });
    expect(toPageParams(undefined as any)).toEqual({ page: 0, size: 10 });
  });
});

describe("api/system.num —— 数字入参转字符串", () => {
  it("★ 0 不会被转成 undefined（否则 0 会被丢掉）", () => {
    expect(num(0)).toBe("0");
    expect(num(1)).toBe("1");
    expect(num(-1)).toBe("-1");
  });

  it("false 不丢（转成字符串后 pickBy 不会剔掉）", () => {
    expect(num(false)).toBe("false");
  });

  it("空值返回 undefined", () => {
    expect(num(undefined)).toBeUndefined();
    expect(num(null)).toBeUndefined();
    expect(num("")).toBeUndefined();
  });
});
