/**
 * @description 路由守卫，目前两种模式：all模式与intelligence模式
 *
 * ★ 状态取自 Pinia store（`useUserStore()` / `useRoutesStore()`）。
 *
 * ★ 时序说明：路由守卫是在 `router.beforeEach` 回调里调用 `useXxxStore()`，
 *   而不是模块顶层调用 —— 回调执行时 app 已经 `app.use(createPinia())`，
 *   所以「no active pinia」不会发生。
 *   ★ 前提：`main.ts` 里必须 **先 `app.use(createPinia())` 再 `app.use(router)`**。
 */
import router from "@/router";
import { useUserStore } from "@/stores/user";
import { useRoutesStore } from "@/stores/routes";
import { getUserMenu } from "@/api/menu";
import ErpProgress from "nprogress";
import { ElMessage } from "element-plus";
import "nprogress/nprogress.css";
import getPageTitle from "@/utils/pageTitle";
import {
  authentication,
  loginInterception,
  progressBar,
  recordRoute,
  routesWhiteList,
} from "@/config";

ErpProgress.configure({
  easing: "ease",
  speed: 500,
  trickleSpeed: 200,
  showSpinner: false,
});

/**
 * ★ 把 error 收敛成纯字符串再交给 console。
 *   axios 的 error 上挂着 request(XMLHttpRequest)/response 等互相引用的字段，
 *   浏览器扩展（React Devtools 的 installHook.js、Vue Devtools）重写 console.*
 *   之后会顺手深展开参数，循环引用直接把调用栈打爆。
 *   这里只给字符串，console 就炸不了。
 */
const safeErrorText = (error: any): string => {
  try {
    if (typeof error === "string") return error;
    const msg = error?.response?.data?.msg;
    if (typeof msg === "string" && msg) return msg;
    if (typeof error?.message === "string" && error.message) return error.message;
    return "未知错误";
  } catch {
    return "未知错误";
  }
};

/**
 * ★ 后端驱动路由：拉取当前登录用户可访问的菜单树。
 *   失败（接口还没上线 / 网络异常 / 返回非数组）一律返回 null，
 *   由调用方回退到前端静态路由 —— 保证「数据库里还没配菜单」时系统照常可用。
 * @returns 菜单树数组；不可用时为 null
 */
async function fetchUserMenuTree(): Promise<any[] | null> {
  try {
    const res = await getUserMenu();
    const data = res && res.data;
    return Array.isArray(data) ? data : null;
  } catch (error) {
    console.warn(
      "后端菜单接口不可用，将回退到前端静态路由:",
      safeErrorText(error)
    );
    return null;
  }
}

/**
 * ★ 全局前置守卫（Vue Router 5）
 *
 *   这里**不再声明 next 回调**：Vue Router 4 起 next() 已废弃
 *   （控制台报 [VUE_ROUTER_R0025]），必须改成「返回值」写法：
 *     next()            → return true
 *     next(false)       → return false
 *     next("/path")     → return "/path"
 *     next({ ... })     → return { ... }
 *
 *   ⚠️ 守卫函数**必须少于 3 个形参**（这里只有 to / from）：
 *      vue-router 只有在 guard.length < 3 时才把返回值当成 next 的参数处理；
 *      形参里留着 next 的话，返回值会被忽略，并报 R0023「next 从未被调用」。
 */
router.beforeEach(async (to, from) => {
  if (progressBar) ErpProgress.start();

  // ★ 页面标题跟着当前路由走。
  //   这行必须放在守卫的最后 —— 守卫用 return 写法后每个分支都会 return，
  //   放最后就永远执行不到了，所以挪到最前面（取值一样，都是当前 to 的标题）。
  document.title = getPageTitle(
    typeof to.meta.title === "string" ? to.meta.title : undefined
  );

  const userStore = useUserStore();
  const routesStore = useRoutesStore();

  // ★ accessToken 只是「已登录」标记位（后端用 Session Cookie 鉴权），
  //   这里只关心它的真值，所以显式转成 boolean。
  let hasToken: boolean = Boolean(userStore.accessToken);

  if (!loginInterception) hasToken = true;

  if (hasToken) {
    if (to.path === "/login") {
      // 已登录还去登录页 → 送回首页（next({ path: "/" })）
      if (progressBar) ErpProgress.done();
      return { path: "/" };
    } else {
      // ★ 用 loaded 标志（而不是 permissions.length > 0）判断是否已初始化：
      //   新注册用户的 permissions 可能为空数组（[] 为真值但 length>0 恒假），
      //   用权限数量判断会导致每次导航重复请求 /auth/me、/auth/menu 并重复 addRoute。
      const hasLoaded = Boolean(userStore.loaded);
      if (hasLoaded) {
        // 权限/动态路由已就绪 → 放行（next()）
        return true;
      } else {
        try {
          let permissions: string[] | false;
          if (!loginInterception) {
            //settings.js loginInterception为false时，创建虚拟权限
            userStore.setPermissions(["admin"]);
            permissions = ["admin"];
          } else {
            permissions = await userStore.getUserInfo();
            if (!permissions) {
              // ★ 静默失败：会话过期时提示已由请求拦截器统一弹过一条
              //   （utils/request.ts → handleSessionExpired），
              //   这里再 throw / 再弹一次就会变成两条提示。
              //   直接清登录态 + 回登录页（不能 throw —— 抛出去会被下面的 catch 接住再弹一次）。
              userStore.resetAccessToken();
              if (progressBar) ErpProgress.done();
              return `/login?redirect=${encodeURIComponent(to.fullPath)}`;
            }
          }

          let accessRoutes: any[] = [];
          // ★ 后端驱动路由：优先用后端下发的菜单树生成路由。
          //   后端没配置菜单 / 当前用户没有菜单授权（空数组）或菜单接口不可用（null）时，
          //   只展示所有登录用户都能访问的公共页面（首页、个人中心），
          //   绝不回退到全量后台菜单（否则新建的 USER 用户会看到所有管理页）。
          const menuTree = await fetchUserMenuTree();
          if (menuTree && menuTree.length) {
            accessRoutes = await routesStore.setRoutesFromMenu(menuTree);
          } else {
            if (menuTree === null) {
              console.warn("后端菜单接口不可用，仅加载公共页面");
            }
            accessRoutes = await routesStore.setPublicRoutes();
            if (
              (!Array.isArray(accessRoutes) || !accessRoutes.length) &&
              authentication === "intelligence"
            ) {
              accessRoutes = await routesStore.setRoutes(permissions as string[]);
            }
          }

          // 确保accessRoutes是数组
          if (!Array.isArray(accessRoutes)) {
            console.error("路由数据格式错误:", accessRoutes);
            accessRoutes = [];
          }

          // 添加路由
          accessRoutes.forEach((item) => {
            router.addRoute(item);
          });

          // ★ 动态路由已注册 → 标记初始化完成，后续导航不再重复拉取/注册
          userStore.setLoaded(true);

          // 确保路由添加完成后，跳转到目标页面
          // ★ 这里必须是 return（而不是 next）—— 动态路由是运行时 addRoute 加进去的，
          //   目标路径在守卫执行前还没注册，return 会让 vue-router 重新解析一次，
          //   这次就能匹配到真正的页面路由了。
          return { ...to, replace: true };
        } catch (error: any) {
          // ★ 只打字符串：守卫失败时还要继续做「清登录态 + 回登录页」，
          //   绝不能让一条 console 调用（可能被浏览器扩展打断）把这段收尾吃掉。
          // ★ 这里**不再弹提示**：会话过期时请求拦截器已经弹过「登录已过期，请重新登录」，
          //   再弹一次就变成两条提示了。
          console.error("路由守卫错误:", safeErrorText(error));
          // ★ 但**非会话过期**的守卫异常（动态路由生成失败之类）必须让用户看见原因 ——
          //   静默把人送回登录页会让人一头雾水。`relogining` 为 true 说明这次失败
          //   的根因就是会话过期（提示已由拦截器弹过），这时才静默。
          if (!userStore.relogining) {
            ElMessage.error(error?.message || "页面加载失败，请重试");
          }
          userStore.resetAccessToken();
          if (progressBar) ErpProgress.done();
          return `/login?redirect=${encodeURIComponent(to.fullPath)}`;
        }
      }
    }
  } else {
    // 检查是否有保存的路由信息（页面刷新场景）
    const savedRoute = sessionStorage.getItem('currentRoute');
    // 目标路由在白名单里 → 放行；否则跳登录页
    //   （三条分支各写一遍 next() 会重复放行，这里合并成一处，行为完全一致）
    let pass = false;
    if (savedRoute) {
      try {
        // 只做一次解析校验：解析失败（catch 分支）也要继续走白名单判断
        void JSON.parse(savedRoute);
        // 如果目标路由不在白名单中，仍然需要登录
        pass = routesWhiteList.indexOf(to.path) !== -1;
      } catch (e) {
        // ★ 只打字符串摘要：把异常对象丢给 console，浏览器扩展的 hook
        //   可能递归序列化它并抛错，把这条 catch 后面的流程一起带崩。
        console.error('解析保存的路由信息失败:', safeErrorText(e));
        // 继续正常的登录检查流程
        pass = routesWhiteList.indexOf(to.path) !== -1;
      }
    } else {
      pass = routesWhiteList.indexOf(to.path) !== -1;
    }

    if (progressBar) ErpProgress.done();
    if (pass) return true;
    return recordRoute
      ? `/login?redirect=${encodeURIComponent(to.fullPath)}`
      : "/login";
  }
});

router.afterEach(() => {
  if (progressBar) ErpProgress.done();
});
