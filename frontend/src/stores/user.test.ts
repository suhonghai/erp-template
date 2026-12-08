import { describe, it, expect, beforeEach, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";

// ★ 只 mock 网络层（api/user），被测的 store 逻辑本身一行都没替换
vi.mock("@/api/user", () => ({
  login: vi.fn(),
  getUserInfo: vi.fn(),
  logout: vi.fn(),
}));

import {
  derivePermissions,
  ROLE_PERMISSION_MAP,
  SESSION_TOKEN,
  useUserStore,
} from "@/stores/user";
import { login as loginApi, getUserInfo as getUserInfoApi } from "@/api/user";

/** 与 src/config/setting.config.ts 的 tokenTableName 保持一致 */
const TOKEN_KEY = "vue-admin-better-2024";

describe("stores/user.derivePermissions —— 角色 → 权限标识", () => {
  it("超级管理员映射成 admin", () => {
    expect(derivePermissions(["SUPER_ADMIN"])).toEqual(["admin"]);
    expect(ROLE_PERMISSION_MAP.SUPER_ADMIN).toBe("admin");
  });

  it("ADMIN 也映射成 admin", () => {
    expect(derivePermissions(["ADMIN"])).toEqual(["admin"]);
  });

  it("没有映射表的角色 → 转小写当权限标识", () => {
    expect(derivePermissions(["AUDITOR"])).toEqual(["auditor"]);
    expect(derivePermissions(["USER_MANAGER"])).toEqual(["user_manager"]);
  });

  it("大小写不敏感（后端给 super_admin 也能认）", () => {
    expect(derivePermissions(["super_admin"])).toEqual(["admin"]);
    expect(derivePermissions(["Super_Admin"])).toEqual(["admin"]);
  });

  it("去重：SUPER_ADMIN + ADMIN 只得到一个 admin", () => {
    expect(derivePermissions(["SUPER_ADMIN", "ADMIN"])).toEqual(["admin"]);
  });

  it("★ 非数组 / 空数组 / null 都返回空数组（不抛异常）", () => {
    expect(derivePermissions(undefined)).toEqual([]);
    expect(derivePermissions(null)).toEqual([]);
    expect(derivePermissions([])).toEqual([]);
    expect(derivePermissions("SUPER_ADMIN")).toEqual([]);
    expect(derivePermissions({})).toEqual([]);
  });

  it("数组里混入空值 / 空白项时被忽略", () => {
    expect(derivePermissions([null, undefined, "", "  ", "AUDITOR"])).toEqual([
      "auditor",
    ]);
  });

  it("多个角色按原顺序返回", () => {
    expect(derivePermissions(["USER_MANAGER", "AUDITOR"])).toEqual([
      "user_manager",
      "auditor",
    ]);
  });
});

describe("stores/user —— SESSION_TOKEN 与登录态", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  it("SESSION_TOKEN 是固定常量 'session'（后端不下发 token，只用 cookie）", () => {
    expect(SESSION_TOKEN).toBe("session");
  });

  it("setAccessToken 同步写入 localStorage", () => {
    const store = useUserStore();
    store.setAccessToken(SESSION_TOKEN);
    expect(store.accessToken).toBe("session");
    expect(window.localStorage.getItem(TOKEN_KEY)).toBe("session");
  });

  it("★ resetAccessToken 清掉 token、权限、权限码与 userInfo", () => {
    const store = useUserStore();
    store.setAccessToken(SESSION_TOKEN);
    store.setPermissions(["admin"]);
    store.setPermissionCodes(["system:user:create"]);
    store.userInfo = { userId: "u1" };

    store.resetAccessToken();

    expect(store.accessToken).toBeFalsy();
    expect(store.permissions).toEqual([]);
    expect(store.permissionCodes).toEqual([]);
    expect(store.userInfo).toBeNull();
    expect(window.localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it("hasPermission 能命中角色标识与后端权限码两种写法", () => {
    const store = useUserStore();
    store.setPermissions(["admin"]);
    store.setPermissionCodes(["system:user:create"]);

    expect(store.hasPermission("admin")).toBe(true);
    expect(store.hasPermission("system:user:create")).toBe(true);
    expect(store.hasPermission("system:user:delete")).toBe(false);
    expect(store.hasPermission("")).toBe(false);
  });

  it("★ login 成功后写入 SESSION_TOKEN 而不是后端 token", async () => {
    // request 拦截器成功时返回的是整个信封 { code, msg, data }，
    // store 里再解构一层 { data } 拿到业务载荷
    (loginApi as any).mockResolvedValue({
      code: 200,
      msg: "ok",
      data: { userId: "u1", displayName: "张三" },
    });

    const store = useUserStore();
    const result = await store.login({ username: "zhangsan", password: "x" });

    expect(result).toBe(true);
    expect(store.accessToken).toBe(SESSION_TOKEN);
    expect(window.localStorage.getItem(TOKEN_KEY)).toBe("session");
  });

  it("★ login 接口没返回 userId 时抛错（不写登录态）", async () => {
    (loginApi as any).mockResolvedValue({ code: 200, msg: "ok", data: {} });

    const store = useUserStore();
    await expect(store.login({ username: "x", password: "y" })).rejects.toThrow();
    expect(store.accessToken).toBeFalsy();
  });

  it("★ getUserInfo 合并角色派生标识与后端权限码", async () => {
    (getUserInfoApi as any).mockResolvedValue({
      code: 200,
      msg: "ok",
      data: {
        userId: "u1",
        displayName: "张三",
        email: "zhangsan@example.com",
        platformRoles: ["SUPER_ADMIN"],
        permissions: ["system:user:create"],
      },
    });

    const store = useUserStore();
    const permissions = await store.getUserInfo();

    expect(permissions).toEqual(["admin", "system:user:create"]);
    expect(store.permissions).toEqual(["admin", "system:user:create"]);
    expect(store.permissionCodes).toEqual(["system:user:create"]);
    expect(store.username).toBe("u1");
    expect(store.userInfo?.displayName).toBe("张三");
    expect(store.userInfo?.email).toBe("zhangsan@example.com");
  });

  it("★ getUserInfo 里角色标识与权限码去重", async () => {
    (getUserInfoApi as any).mockResolvedValue({
      code: 200,
      msg: "ok",
      data: {
        userId: "u1",
        platformRoles: ["SUPER_ADMIN"],
        permissions: ["admin", "system:user:create"],
      },
    });

    const store = useUserStore();
    const permissions = await store.getUserInfo();
    expect(permissions).toEqual(["admin", "system:user:create"]);
  });

  it("getUserInfo 接口失败时返回 false 而不是抛异常", async () => {
    (getUserInfoApi as any).mockRejectedValue(new Error("network down"));

    const store = useUserStore();
    await expect(store.getUserInfo()).resolves.toBe(false);
  });
});
