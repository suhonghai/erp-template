/**
 * @author https://github.com/zxwk1998/vue-admin-better （不想保留author可删除）
 * @description 路由守卫，目前两种模式：all模式与intelligence模式
 *
 * ★ Pinia 迁移改造点：
 *   原先用 Vuex（`store.getters["user/accessToken"]` / `store.dispatch(...)`），
 *   现在改用 Pinia store。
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
import VabProgress from "nprogress";
import "nprogress/nprogress.css";
import getPageTitle from "@/utils/pageTitle";
import {
  authentication,
  loginInterception,
  progressBar,
  recordRoute,
  routesWhiteList,
} from "@/config";
import { ElMessage } from "element-plus";

VabProgress.configure({
  easing: "ease",
  speed: 500,
  trickleSpeed: 200,
  showSpinner: false,
});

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
    console.warn("后端菜单接口不可用，将回退到前端静态路由:", error);
    return null;
  }
}

router.beforeEach(async (to, from, next) => {
  if (progressBar) VabProgress.start();

  const userStore = useUserStore();
  const routesStore = useRoutesStore();

  // ★ accessToken 只是「已登录」标记位（后端用 Session Cookie 鉴权），
  //   这里只关心它的真值，所以显式转成 boolean。
  let hasToken: boolean = Boolean(userStore.accessToken);

  if (!loginInterception) hasToken = true;

  if (hasToken) {
    if (to.path === "/login") {
      next({ path: "/" });
      if (progressBar) VabProgress.done();
    } else {
      const hasPermissions =
        userStore.permissions && userStore.permissions.length > 0;
      if (hasPermissions) {
        next();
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
              throw new Error("获取用户权限失败");
            }
          }

          let accessRoutes: any[] = [];
          // ★ 后端驱动路由：优先用后端下发的菜单树生成路由；
          //   拉不到 / 为空 / 生成不出来 → 回退到前端静态 asyncRoutes（不白屏）
          const menuTree = await fetchUserMenuTree();
          if (menuTree && menuTree.length) {
            accessRoutes = await routesStore.setRoutesFromMenu(menuTree);
          }
          if (!Array.isArray(accessRoutes) || !accessRoutes.length) {
            console.warn("后端菜单为空或不可用，回退到前端静态路由");
            accessRoutes = await routesStore.setAllRoutes();
            // 极端兜底：静态路由也一个都没生成时，再按权限试一次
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

          // 确保路由添加完成后，跳转到目标页面
          next({ ...to, replace: true });
        } catch (error: any) {
          console.error("路由守卫错误:", error);
          ElMessage.error(error.message || "发生错误，请重新登录");
          userStore.resetAccessToken();
          next(`/login?redirect=${to.path}`);
          if (progressBar) VabProgress.done();
        }
      }
    }
  } else {
    // 检查是否有保存的路由信息（页面刷新场景）
    const savedRoute = sessionStorage.getItem('currentRoute');
    if (savedRoute) {
      try {
        const routeInfo = JSON.parse(savedRoute);
        // 如果目标路由不在白名单中，仍然需要登录
        if (routesWhiteList.indexOf(to.path) !== -1) {
          next();
        } else {
          // 检查当前路径是否需要登录
          if (recordRoute) {
            next(`/login?redirect=${to.path}`);
          } else {
            next("/login");
          }
        }
      } catch (e) {
        console.error('解析保存的路由信息失败:', e);
        // 继续正常的登录检查流程
        if (routesWhiteList.indexOf(to.path) !== -1) {
          next();
        } else {
          if (recordRoute) {
            next(`/login?redirect=${to.path}`);
          } else {
            next("/login");
          }
        }
      }
    } else {
      if (routesWhiteList.indexOf(to.path) !== -1) {
        next();
      } else {
        if (recordRoute) {
          next(`/login?redirect=${to.path}`);
        } else {
          next("/login");
        }
      }
    }

    if (progressBar) VabProgress.done();
  }
  document.title = getPageTitle(
    typeof to.meta.title === "string" ? to.meta.title : undefined
  );
});

router.afterEach(() => {
  if (progressBar) VabProgress.done();
});
