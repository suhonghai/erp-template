import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import request from "@/utils/request";

/**
 * ★ 回归测试：本轮开发中真实踩过的坑
 *
 *   1. pickBy 丢 0 值 —— 早期版本用 `pickBy(config.data, identity)`，
 *      lodash 的 identity 返回第一个**真值**，所以 orderNum=0 / enabled=false /
 *      status="0" 这些字段会被静默剔除，后端收到的请求缺字段。
 *      现在改成只剔 undefined / null。
 *
 *   2. 4xx 不该重试 —— 早期版本只排除了 401/403/429，
 *      结果注册页密码不合法时一次点击发了 4 个请求。
 *      现在 4xx 全部不重试，只有 5xx 和网络中断才重试。
 *
 *   注意：这里**不 mock 被测逻辑**（拦截器本身），
 *   只替换 axios 的 adapter（网络层），让拦截器真实跑一遍。
 */

/** 捕获拦截器处理后、真正发出去的请求配置 */
let captured: any[] = [];
/** adapter 被调用的次数（用来判断有没有重试） */
let callCount = 0;

const okResponse = (config: any) => ({
  data: { code: 200, msg: "ok", data: {} },
  status: 200,
  statusText: "OK",
  headers: { "content-type": "application/json" },
  config,
});

const httpError = (config: any, status: number, msg = "参数错误") => {
  const error: any = new Error(`Request failed with status code ${status}`);
  error.config = config;
  error.isAxiosError = true;
  error.response = {
    status,
    data: { msg },
    headers: { "content-type": "application/json" },
    config,
  };
  return error;
};

beforeEach(() => {
  captured = [];
  callCount = 0;
  setActivePinia(createPinia());

  request.defaults.adapter = vi.fn(async (config: any) => {
    callCount += 1;
    captured.push(config);
    return okResponse(config);
  }) as any;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("request 请求拦截器 —— 数据不能被吃成空值", () => {
  it("★ orderNum=0 不会被丢掉（早期 pickBy bug 回归）", async () => {
    await request({
      url: "/v1/admin/orders",
      method: "post",
      data: { orderNum: 0, name: "测试" },
      // 关掉 axios 自带的 transformRequest，否则 data 会在到达 adapter 前被再次改写
      transformRequest: [],
    } as any);

    expect(captured).toHaveLength(1);
    expect(captured[0].data.orderNum).toBe(0);
    expect(captured[0].data.name).toBe("测试");
  });

  it("★ false / 空串也保留，只剔 undefined 和 null", async () => {
    await request({
      url: "/v1/admin/orders",
      method: "post",
      data: {
        orderNum: 0,
        enabled: false,
        remark: "",
        parentId: 0,
        status: "0",
        missing: undefined,
        absent: null,
      },
      transformRequest: [],
    } as any);

    const data = captured[0].data;
    expect(data.orderNum).toBe(0);
    expect(data.enabled).toBe(false);
    expect(data.remark).toBe("");
    expect(data.parentId).toBe(0);
    expect(data.status).toBe("0");
    expect("missing" in data).toBe(false);
    expect("absent" in data).toBe(false);
  });

  it("FormData 原样透传（不能被展开成普通对象）", async () => {
    const form = new FormData();
    form.append("file", "x");
    await request({
      url: "/v1/admin/upload",
      method: "post",
      data: form,
      transformRequest: [],
    } as any);
    expect(captured[0].data).toBe(form);
  });

  it("同源请求自动带上 withCredentials（后端靠 SESSION cookie 鉴权）", async () => {
    await request({ url: "/v1/auth/me", method: "get" } as any);
    expect(captured[0].withCredentials).toBe(true);
  });
});

describe("request 响应拦截器 —— 4xx 不重试", () => {
  beforeEach(() => {
    request.defaults.adapter = vi.fn(async (config: any) => {
      callCount += 1;
      captured.push(config);
      throw httpError(config, 400);
    }) as any;
  });

  it("★ 400 响应不会重发（只发 1 次）", async () => {
    await expect(
      request({ url: "/v1/admin/users", method: "post", data: { a: 1 } } as any)
    ).rejects.toBeTruthy();

    expect(callCount).toBe(1);
  });

  it("★ 400 也不会重发 3 次（早期 bug：一次点击 4 个请求）", async () => {
    await expect(
      request({ url: "/v1/auth/local/register", method: "post", data: {} } as any)
    ).rejects.toBeTruthy();
    // 注册接口即使不走 400，也因为 isLoginApi 不重试
    expect(callCount).toBe(1);
  });
});

describe("request 响应拦截器 —— 4xx 的各种状态码都不重试", () => {
  it.each([400, 401, 403, 404, 409, 422, 429])(
    "HTTP %i 只请求一次",
    async (status) => {
      request.defaults.adapter = vi.fn(async (config: any) => {
        callCount += 1;
        throw httpError(config, status);
      }) as any;

      await expect(
        request({ url: "/v1/admin/users", method: "get" } as any)
      ).rejects.toBeTruthy();

      expect(callCount).toBe(1);
    }
  );
});

describe("request 响应拦截器 —— 5xx 才重试", () => {
  it("500 会重试（用小 retryDelay 加快测试）", async () => {
    request.defaults.adapter = vi.fn(async (config: any) => {
      callCount += 1;
      throw httpError(config, 500);
    }) as any;

    await expect(
      request({
        url: "/v1/admin/users",
        method: "get",
        retry: 1,
        retryDelay: 5,
      } as any)
    ).rejects.toBeTruthy();

    // 首发 1 次 + 重试 1 次 = 2 次
    expect(callCount).toBe(2);
  });
});

describe("request 响应拦截器 —— 业务码", () => {
  it("code=200 正常返回", async () => {
    const result: any = await request({ url: "/v1/auth/me", method: "get" } as any);
    expect(result.code).toBe(200);
  });

  it("非 JSON 响应（后端登出 302 → HTML）不报错", async () => {
    request.defaults.adapter = vi.fn(async (config: any) => ({
      data: "<html>ok</html>",
      status: 200,
      statusText: "OK",
      headers: { "content-type": "text/html" },
      config,
    })) as any;

    const result: any = await request({
      url: "/v1/auth/logout",
      method: "post",
    } as any);
    expect(result.code).toBe(0);
    expect(result.data).toBe("<html>ok</html>");
  });
});
