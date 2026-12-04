/**
 * @description 登录、获取用户信息、退出登录、清除登录态
 *
 * ★ ERP 模板改造点：
 *   后端是 Spring Session 鉴权，登录响应**不返回 token**，而是下发 SESSION cookie。
 *   所以这里的 accessToken 只是「本地已登录」的标记位，真正的凭证在 cookie 里；
 *   请求拦截器带的 accessToken 头后端会忽略。
 */

import { getUserInfo, login, logout } from "@/api/user";
import {
  getAccessToken,
  removeAccessToken,
  setAccessToken,
} from "@/utils/accessToken";
import { resetRouter } from "@/router";
import { title } from "@/config";
import { ElMessage } from "element-plus";

/** 登录态标记：后端不下发 token，用常量占位表示「已登录」 */
export const SESSION_TOKEN = "session";

/**
 * 后端角色 → 前端权限标识映射。
 * 前端路由用 meta.permissions 过滤，约定超级管理员为 admin。
 */
const ROLE_PERMISSION_MAP = {
  SUPER_ADMIN: "admin",
  ADMIN: "admin",
};

/**
 * 由后端返回的 platformRoles 推导前端 permissions。
 * @param {string[]} platformRoles 后端角色集合，如 ["SUPER_ADMIN"]
 * @returns {string[]} 前端权限标识集合
 */
export function derivePermissions(platformRoles) {
  if (!Array.isArray(platformRoles) || platformRoles.length === 0) return [];
  const permissions = [];
  platformRoles.forEach((role) => {
    const code = String(role || "").trim().toUpperCase();
    if (!code) return;
    const permission = ROLE_PERMISSION_MAP[code] || code.toLowerCase();
    if (!permissions.includes(permission)) permissions.push(permission);
  });
  return permissions;
}

const state = () => ({
  accessToken: getAccessToken(),
  username: "",
  avatar: "",
  permissions: [],
});
const getters = {
  accessToken: (state) => state.accessToken,
  username: (state) => state.username,
  avatar: (state) => state.avatar,
  permissions: (state) => state.permissions,
};
const mutations = {
  setAccessToken(state, accessToken) {
    state.accessToken = accessToken;
    setAccessToken(accessToken);
  },
  setUsername(state, username) {
    state.username = username;
  },
  setAvatar(state, avatar) {
    state.avatar = avatar;
  },
  setPermissions(state, permissions) {
    state.permissions = permissions;
  },
};
const actions = {
  setPermissions({ commit }, permissions) {
    commit("setPermissions", permissions);
  },
  async login({ commit }, userInfo) {
    const { data } = await login(userInfo);
    if (!data || !data.userId) {
      ElMessage.error("登录接口异常，未正确返回用户信息");
      throw new Error("登录接口异常");
    }
    // 后端不返回 token：登录成功即代表 SESSION cookie 已经建立
    commit("setAccessToken", SESSION_TOKEN);
    const hour = new Date().getHours();
    const thisTime =
      hour < 8
        ? "早上好"
        : hour <= 11
        ? "上午好"
        : hour <= 13
        ? "中午好"
        : hour < 18
        ? "下午好"
        : "晚上好";
    ElMessage.success(`欢迎登录${title}，${thisTime}！`);
    return true;
  },
  async getUserInfo({ commit }) {
    try {
      const { data } = await getUserInfo();
      if (!data) {
        ElMessage.error("验证失败，请重新登录...");
        return false;
      }
      // 后端返回 {userId, displayName, email, avatarUrl, oauthProvider, platformRoles}
      // 这里映射成前端需要的 {username, avatar, permissions}
      const username = data.userId || data.displayName || "";
      const avatar = data.avatarUrl || "";
      const permissions = derivePermissions(data.platformRoles);
      commit("setPermissions", permissions);
      commit("setUsername", username);
      commit("setAvatar", avatar);
      return permissions;
    } catch (error) {
      console.error("获取用户信息失败:", error);
      ElMessage.error("获取用户信息失败，请重新登录");
      return false;
    }
  },
  async logout({ dispatch }) {
    try {
      await logout();
    } catch (error) {
      // 后端登出是 302 跳回前端首页，这里即使报错也要把前端登录态清掉
      console.warn("登出接口调用失败，仍在前端清理登录态:", error);
    }
    await dispatch("resetAccessToken");
    await resetRouter();
    location.reload();
  },
  resetAccessToken({ commit }) {
    commit("setPermissions", []);
    commit("setAccessToken", "");
    removeAccessToken();
  },
};
export default { state, getters, mutations, actions };
