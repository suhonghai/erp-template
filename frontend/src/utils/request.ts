import axios from "axios";
import {
  baseURL,
  contentType,
  debounce,
  invalidCode,
  loginInterception,
  noPermissionCode,
  requestTimeout,
  successCode,
  tokenName,
} from "@/config";
import { useUserStore } from "@/stores/user";
import qs from "qs";
import router from "@/router";
import { isArray } from "@/utils/validate";
import { ElLoading, ElMessage } from "element-plus";
// ★ 不引入 mockjs —— 仓库里没有 mock 目录，前端连真后端。
//   「生产环境引入 mock 数据」那段在生产环境里会拦截所有请求。

let loadingInstance: any;

/**
 * @description 是否是登录接口
 * 登录失败属于「表单校验失败」，不应该清登录态、也不该刷新页面，
 * 由登录页自己给出提示。
 */
const isLoginApi = (url: any) =>
  typeof url === "string" && url.indexOf("/v1/auth/local/login") !== -1;

/**
 * @description 注册接口：与登录接口一样属于「表单提交」，
 * 失败提示统一交给注册页自己给，拦截器不再重复弹一次。
 */
const isRegisterApi = (url: any) =>
  typeof url === "string" && url.indexOf("/v1/auth/local/register") !== -1;

/** 登录 / 注册这类表单接口：拦截器不弹全局提示，由页面统一展示 */
const isAuthFormApi = (url: any) => isLoginApi(url) || isRegisterApi(url);

/**
 * @description Spring Security CSRF：CookieCsrfTokenRepository 默认
 *   cookie 名 `XSRF-TOKEN`、header 名 `X-XSRF-TOKEN`。
 *   写方法需要把 cookie 值回填到 header，否则会被 403 拦掉。
 */
const CSRF_COOKIE_NAME = "XSRF-TOKEN";
const CSRF_HEADER_NAME = "X-XSRF-TOKEN";

/** 从 document.cookie 读取指定名字的 cookie 值（读不到返回空串） */
const readCookie = (name: string): string => {
  if (typeof document === "undefined" || !document.cookie) return "";
  const prefix = `${name}=`;
  const parts = document.cookie.split("; ");
  for (const part of parts) {
    if (part.startsWith(prefix)) {
      try {
        return decodeURIComponent(part.slice(prefix.length));
      } catch {
        return part.slice(prefix.length);
      }
    }
  }
  return "";
};

let csrfBootstrap: Promise<void> | null = null;
/** CSRF 令牌缺失的提示只弹一次，避免每次提交都刷屏 */
let csrfWarned = false;

/**
 * ★ 取不到 XSRF-TOKEN 时给用户一句可见提示。
 *   静默继续的话，后续写请求会被 Spring 的 CsrfFilter 拦成 403，
 *   界面上只剩一句「请求失败」，用户完全不知道原因。
 */
const warnCsrfMissing = () => {
  if (csrfWarned) return;
  csrfWarned = true;
  try {
    ElMessage.warning(
      "安全校验令牌（CSRF）获取失败，本次提交可能被服务器拒绝，请刷新页面后重试"
    );
  } catch {
    // 提示组件都坏了就别再抛
  }
};

/**
 * ★ 确保写请求前 CSRF cookie 已经存在。
 *   Spring 的 CsrfFilter 会在任意一个未豁免的 GET 响应上下发 XSRF-TOKEN cookie；
 *   注册页没有「登录前 GET」，所以这里主动发一个轻量匿名 GET（/v1/auth/methods）
 *   来触发下发。用裸 axios 发，避免再次进入本文件的拦截器（也不会弹全局提示）。
 *   ★ 读不到 cookie 时**不再静默**：给一次可见提示（见 warnCsrfMissing），
 *     否则用户只会在写请求上看到一个没头没脑的 403。
 */
export async function ensureCsrfCookie(): Promise<void> {
  if (readCookie(CSRF_COOKIE_NAME)) return;
  if (!csrfBootstrap) {
    csrfBootstrap = axios
      .get(`${baseURL}/v1/auth/methods`, {
        withCredentials: true,
        timeout: requestTimeout,
      })
      .then(() => undefined)
      .catch(() => undefined)
      .finally(() => {
        csrfBootstrap = null;
      });
  }
  await csrfBootstrap;
  // 兜底请求跑完了还是拿不到 cookie → 明确告诉用户，别让他对着 403 猜
  if (!readCookie(CSRF_COOKIE_NAME)) {
    warnCsrfMissing();
  }
}

/**
 * @description 静默接口：后端登出是 302 跳回站点根路径，最终响应可能是 404/HTML，
 * 这里不做业务码校验、不弹错误提示（登出失败也不影响前端清理登录态）。
 */
const isSilentApi = (url: any) =>
  typeof url === "string" && url.indexOf("/v1/auth/logout") !== -1;

/**
 * @description 会话过期：统一出口 —— 只弹一条中文提示、只跳一次登录页。
 *
 * ★ 为什么要单独抽一个函数：
 *   一次 `GET /api/v1/auth/me` 返回 401 会依次穿过三层（请求拦截器 / store /
 *   路由守卫），每层都弹一次提示；并发 401 更会弹一串。
 *   这里用 user store 里的 `relogining` 标志位做去重：
 *   第一个 401 进来就置位，后面的直接返回 —— 不重复弹提示、不重复 router.replace。
 * ★ 文案**不透传后端 msg**：后端给的是英文 "Session expired"。
 */
const handleSessionExpired = () => {
  const userStore = useUserStore();
  // ★ 并发 401：已经处理过了就直接返回（不弹提示、不清态、不跳转）
  if (userStore.relogining) return;
  userStore.relogining = true;
  ElMessage.error("登录已过期，请重新登录");
  // ★ 先记下会话过期时所在的页面：登录成功后要跳回这里，而不是回首页
  const current = router.currentRoute.value;
  const redirect =
    current && current.path && current.path !== "/login"
      ? current.fullPath
      : "";
  // ★ 后端是 Session 鉴权，401 表示会话已失效，
  //   清掉本地登录标记并回到登录页（不要用整页 reload）
  // ★ 清登录态走 Pinia action：useUserStore().resetAccessToken()
  userStore.resetAccessToken();
  if (loginInterception) {
    router
      .replace(
        redirect ? { path: "/login", query: { redirect } } : { path: "/login" }
      )
      .catch(() => {});
  }
};

/**
 * @description 处理code异常
 * @param code 业务状态码
 * @param msg 提示信息
 * @param url 请求地址
 */
const handleCode = (code: any, msg: any, url: any) => {
  // ★ 登录/注册接口的失败提示统一交给页面给：避免同一个失败弹两次
  const isAuthForm = isAuthFormApi(url);
  switch (code) {
    case invalidCode:
      // ★ 登录/注册接口的 401 是「账号密码错」/表单失败，不是「会话过期」，交给页面处理
      if (isAuthForm) break;
      // ★ 401 = 会话已失效 → 走统一出口（中文提示 + 只跳一次）
      handleSessionExpired();
      break;
    case noPermissionCode:
      // ★ 403 是「当前操作没有权限」而不是会话过期：
      //   直接在页面弹出后端的中文提示即可，不要强制跳 /401 页面
      //   （例如 USER_ADMIN 越权分配 SUPER_ADMIN 角色时，后端返回
      //   「只有 SUPER_ADMIN 可以分配 SUPER_ADMIN 角色」—— 弹提示、留在原页）。
      if (!isAuthForm) ElMessage.error(msg || "没有权限执行该操作");
      break;
    default:
      if (!isAuthForm) ElMessage.error(msg || `后端接口${code}异常`);
      break;
  }
};

/**
 * ★ 登录失败原因快照（**只存原始值**：number / string）。
 *
 *   登录接口失败时，拦截器会在做任何「可能抛异常」的事之前（弹提示、打日志）
 *   先把 HTTP 状态码和后端 msg 记到这里，登录页再取走展示。
 *   这样即使后面某一步被浏览器扩展（React Devtools 的 installHook.js、
 *   Vue Devtools）打断，用户看到的仍然是「为什么登录失败」，
 *   而不是一句没有信息量的 "Maximum call stack size exceeded"。
 */
export interface LoginFailure {
  status: number;
  code: number;
  msg: string;
}

let loginFailure: LoginFailure = { status: 0, code: 0, msg: "" };

/** 读取最近一次登录失败的原因（副本，调用方改不到内部状态） */
export function getLoginFailure(): LoginFailure {
  return { ...loginFailure };
}

/** 清空登录失败原因（每次发起登录前调用，避免上一次的原因串味） */
export function clearLoginFailure(): void {
  loginFailure = { status: 0, code: 0, msg: "" };
}

/** 把后端返回体里的 code/msg 收敛成原始值（对象一律不要） */
const plainCode = (value: any): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};
const plainMsg = (value: any): string =>
  typeof value === "string" ? value : "";


// 请求重试配置
const retryConfig = {
  retry: 3, // 重试次数
  retryDelay: 1000, // 重试间隔时间
};

// 创建axios实例
const instance = axios.create({
  baseURL,
  timeout: requestTimeout,
  headers: {
    "Content-Type": contentType,
  },
});

// 请求重试方法
(instance.defaults as any).retry = retryConfig.retry;
(instance.defaults as any).retryDelay = retryConfig.retryDelay;

// 请求拦截器
instance.interceptors.request.use(
  (config) => {
    // ★ 登录态标记取自 useUserStore().accessToken
    const userStore = useUserStore()
    if (userStore.accessToken) {
      config.headers[tokenName] = userStore.accessToken;
    }

    // ★ 后端靠 SESSION cookie 鉴权，同源请求必须带上 cookie；
    // 跨域请求（演示用的外部接口）不能带 withCredentials，否则会被 CORS 拦掉
    if (!/^https?:\/\//i.test(config.url || "")) {
      config.withCredentials = true;
    }

    // ★ CSRF：写方法回填 X-XSRF-TOKEN header（值取自 XSRF-TOKEN cookie）
    const method = (config.method || "get").toUpperCase();
    if (["POST", "PUT", "DELETE", "PATCH"].includes(method)) {
      const csrfToken = readCookie(CSRF_COOKIE_NAME);
      if (csrfToken && !config.headers[CSRF_HEADER_NAME]) {
        config.headers[CSRF_HEADER_NAME] = csrfToken;
      }
    }

    // ★★ 修复早期埋的数据丢失 bug：
    //   原实现是 `pickBy(config.data, identity)`，lodash 的 identity 是
    //   「返回第一个真值参数的函数」，所以值为 0 / false / "" 的字段会被**静默剔除**。
    //   后果：表单提交 orderNum=0、parentId=0、status="0"、金额 0、enabled=false 时，
    //   这些字段直接从请求体里消失，后端收到的是缺字段的请求。
    //   现在只剔除 undefined 和 null，保留 0 / false / ""。
    //   FormData 不能用 Object.entries 展开，原样保留。
    if (config.data && !(config.data instanceof FormData)) {
      config.data = Object.fromEntries(
        Object.entries(config.data as Record<string, any>).filter(
          ([, v]) => v !== undefined && v !== null
        )
      );
    }
    if (
      config.data &&
      config.headers["Content-Type"] ===
        "application/x-www-form-urlencoded;charset=UTF-8"
    )
      config.data = qs.stringify(config.data);
    if (debounce.some((item) => config.url!.includes(item)))
      loadingInstance = ElLoading.service();

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// 响应拦截器
instance.interceptors.response.use(
  (response) => {
    if (loadingInstance) loadingInstance.close();

    const { data, config } = response;

    // ★ 后端登出是 302 跳回前端首页，最终响应是 HTML 而非 JSON，
    // 这类响应不做业务码校验
    //   （response.headers 的取值类型是联合类型，这里统一收敛成字符串）
    const rawContentType = response.headers?.["content-type"];
    const contentType = Array.isArray(rawContentType)
      ? rawContentType.join(";")
      : typeof rawContentType === "string"
        ? rawContentType
        : "";
    if (contentType.indexOf("application/json") === -1) {
      return { code: 0, msg: "success", data: response.data };
    }

    // 判断data是否为undefined或null
    if (data === undefined || data === null) {
      if (!isAuthFormApi(config && config.url)) {
        ElMessage.error("后端接口返回数据为空");
      }
      return Promise.reject("后端接口返回数据为空");
    }

    // 登出接口不做业务码校验
    if (isSilentApi(config && config.url)) {
      return data;
    }

    // 安全地解构code和msg，避免undefined异常
    const code = data.code !== undefined ? data.code : null;
    const msg = data.msg !== undefined ? data.msg : "未知错误";

    // 操作正常Code数组
    const codeVerificationArray = isArray(successCode)
      ? [...successCode]
      : [...[successCode]];

    // 是否操作正常
    if (code !== null && codeVerificationArray.includes(code)) {
      return data;
    } else {
      // ★ 登录/注册接口：先把失败原因存成纯字符串，再交给 handleCode
      if (isAuthFormApi(config && config.url)) {
        loginFailure = {
          status: 0,
          code: plainCode(code),
          msg: plainMsg(msg),
        };
      }
      handleCode(code, msg, config && config.url);
      return Promise.reject(
        `请求异常拦截:${JSON.stringify({
          url: config.url,
          code,
          msg,
        })}` || "Error"
      );
    }
  },
  (error) => {
    if (loadingInstance) loadingInstance.close();

    // 处理请求重试
    const { config } = error;
    // ★ 鉴权失败(401)、无权限(403)、限流(429)以及登录接口都不重试，
    // 否则一次密码错误会被放大成 4 次请求，容易触发后端的登录限流
    const errorStatus = error.response && error.response.status;
    // ★ 4xx 全部不重试 —— 它是「请求本身有问题」（参数错、格式错、鉴权失败…），
    //   重发同样的请求结果不会变，只会把 1 次失败放大成 4 次。
    //   只排除 401/403/429 是不够的：注册页密码只有 6 位（后端要求 8 位）时
    //   一次点击会发 4 个请求，Network 面板里一片红。
    //   只有 5xx（服务端错误）和网络中断才值得重试。
    const noRetry =
      (errorStatus >= 400 && errorStatus < 500) ||
      isLoginApi(config && config.url) ||
      // 登出接口：失败也无需重试，更不能卡 1s 等重试（配合登出立即跳转）
      isSilentApi(config && config.url);
    if (config && (config as any).retry && !noRetry) {
      // 设置当前重试次数
      (config as any).__retryCount = (config as any).__retryCount || 0;

      // 检查是否可以重试
      if ((config as any).__retryCount < (config as any).retry) {
        // 增加重试次数
        (config as any).__retryCount += 1;

        // 创建新的Promise进行重试
        const backoff = new Promise((resolve) => {
          setTimeout(() => {
            console.log(
              `重试请求: ${config.url}, 尝试次数: ${(config as any).__retryCount}`
            );
            resolve(null);
          }, (config as any).retryDelay || 1000);
        });

        // 重新发起请求
        return backoff.then(() => instance(config));
      }
    }

    // 处理undefined或无法解析的错误情况
    if (!error) {
      ElMessage.error("发生未知错误");
      return Promise.reject("发生未知错误");
    }

    const { response, message } = error;
    if (response && response.data) {
      const { status, data } = response;
      // ★ 登录/注册接口：先把失败原因存成纯字符串（状态码 + 后端 msg），
      //   再走 handleCode —— 这样即使弹提示那一步被浏览器扩展打断，
      //   页面也还能拿到「为什么失败」。
      if (isAuthFormApi(config && config.url)) {
        loginFailure = {
          status: plainCode(status),
          code: plainCode(data?.code),
          msg: plainMsg(data?.msg),
        };
      }
      if (!isSilentApi(config && config.url)) {
        handleCode(status, data.msg || message || "未知错误", config && config.url);
      }
      return Promise.reject(error);
    } else {
      // ★ 401 且响应体为空（后端没回 JSON）时，也要走「会话过期」统一出口，
      //   否则这里会弹一条「后端接口未知异常」，和拦截器那条重复。
      // ★ 登录 / 注册这类表单接口不走这里 —— 它们要继续往下走，
      //   把失败原因存给页面（注册接口返回 401 空体时，会被误判成「登录已过期」
      //   → 误弹提示 + 误清登录态）。
      if (errorStatus === 401 && !isAuthFormApi(config && config.url)) {
        handleSessionExpired();
        return Promise.reject(error);
      }

      let errorMsg = "后端接口未知异常";

      if (message) {
        if (message === "Network Error") {
          errorMsg = "后端接口连接异常";
        } else if (message.includes("timeout")) {
          errorMsg = "后端接口请求超时";
        } else if (message.includes("Request failed with status code")) {
          const code = message.substr(message.length - 3);
          errorMsg = `后端接口${code}异常`;
        }
      }

      if (!isAuthFormApi(config && config.url)) {
        ElMessage.error(errorMsg);
      }
      // ★ 登录/注册接口：网络层失败（超时/断网）也要留一条原因给页面
      if (isAuthFormApi(config && config.url)) {
        // ★ 带上真实状态码（如 401 空体）—— 页面据此判断是「会话过期」还是「表单失败」
        loginFailure = {
          status: plainCode(errorStatus),
          code: 0,
          msg: errorMsg,
        };
      }
      return Promise.reject(error);
    }
  }
);

export default instance;
