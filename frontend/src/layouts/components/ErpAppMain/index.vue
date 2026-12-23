<template>
  <div v-if="routerView" class="app-main-container">
    <!-- ★ 页面里不放任何第三方推广入口（角标组件）——
         ERP 交付物里不该带别人的 GitHub 链接 -->
    <!--
      ★ Vue Router 5 不允许 <router-view> 直接放在 <keep-alive> 里
        （控制台报 [VUE_ROUTER_R0060]），
        官方要求改成「router-view 的 v-slot + keep-alive + component」三段式：
          <router-view v-slot="{ Component }">
            <keep-alive>
              <component :is="Component" />
            </keep-alive>
          </router-view>

        ★ include（cachedRoutes，标签页缓存名单）与 max（keepAliveMaxNum）
          保持原样 —— 标签页缓存逻辑完全依赖这两个参数。
          ★ :key="key"（当前路由 path）也照旧，缓存粒度还是「一个 path 一个实例」。
    -->
    <router-view v-slot="{ Component }">
      <transition mode="out-in" name="fade-transform">
        <keep-alive :include="cachedRoutes" :max="keepAliveMaxNum">
          <component :is="Component" :key="key" class="app-main-height" />
        </keep-alive>
      </transition>
    </router-view>
    <footer v-show="footerCopyright" class="footer-copyright">
      Copyright
      <el-icon><CopyDocument /></el-icon>
      <!-- ★ 版权文案取自 src/config/setting.config.js 的 copyright，
           交付方自行填写；为空则不显示这段文字 -->
      <template v-if="copyright">{{ copyright }} {{ fullYear }}</template>
      <template v-else>{{ fullYear }}</template>
    </footer>
  </div>
</template>

<script>
// ★ 用 Pinia（Options API 组件用 setup() 取出 store 实例）
import { useTabsBarStore } from "@/stores/tabsBar";
import { useSettingsStore } from "@/stores/settings";
import { copyright, footerCopyright, keepAliveMaxNum, title } from "@/config";
import { CopyDocument } from "@element-plus/icons-vue";
import eventBus from "@/utils/eventBus";

export default {
  name: "ErpAppMain",
  components: {
    CopyDocument,
  },
  setup() {
    const tabsBarStore = useTabsBarStore();
    const settingsStore = useSettingsStore();
    return { tabsBarStore, settingsStore };
  },
  data() {
    return {
      show: false,
      fullYear: new Date().getFullYear(),
      copyright,
      title,
      keepAliveMaxNum,
      routerView: true,
      footerCopyright,
    };
  },
  computed: {
    visitedRoutes() {
      return this.tabsBarStore.visitedRoutes;
    },
    device() {
      return this.settingsStore.device;
    },
    cachedRoutes() {
      const cachedRoutesArr = [];
      this.visitedRoutes.forEach((item) => {
        /*
         * ★ keep-alive 的 include 匹配的是**组件名**（SFC defineOptions 的 name），
         *   不是路由名。
         *   **不要 push 路由名**（后端菜单生成的 Menu11/Menu12…）——
         *   跟组件名永远对不上 → include 名单命中不到任何组件 → 缓存从未生效，
         *   切走标签页再切回页面就重建，表单内容/查询条件全丢。
         *   现在改用路由 meta 里带的组件名（meta.keepAliveName，
         *   由 utils/keepAlive.ts 的映射表在生成路由时写入）。
         *   没有 keepAliveName 的页面 = 不缓存（不写进名单）。
         */
        const keepAliveName = item.meta && item.meta.keepAliveName;
        if (!item.meta?.noKeepAlive && keepAliveName) {
          cachedRoutesArr.push(keepAliveName);
        }
      });
      return cachedRoutesArr;
    },
    key() {
      return this.$route.path;
    },
  },
  watch: {
    $route: {
      handler(route) {
        /*
         * ★ 手机端切页时收起的是**抽屉**（mobileMenuOpen），
         *   不是把侧栏折叠成图标窄条。
         *
         *   **不要调 foldSideBar()**（= collapse = true）：
         *   那是「手机上侧栏常驻、切页自动折叠」的做法。
         *   侧栏收进抽屉之后，折叠态会让抽屉里的菜单只剩一列图标
         *   （子菜单还变成自绘的图标触发器），完全没法用 ——
         *   而且它还会把电脑端的折叠状态一起改掉。
         */
        if ("mobile" === this.device) this.settingsStore.closeMobileMenu();
      },
      immediate: true,
    },
  },
  created() {
    // 监听事件总线中的reload-router-view事件
    eventBus.on("reload-router-view", this.reloadRouterView);
  },
  beforeUnmount() {
    // 组件销毁前移除事件监听
    eventBus.off("reload-router-view", this.reloadRouterView);
  },
  mounted() {},
  methods: {
    // 重新加载路由视图
    reloadRouterView() {
      this.routerView = false;
      this.$nextTick(() => {
        this.routerView = true;
      });
    },
  },
};
</script>

<style lang="scss" scoped>
.app-main-container {
  position: relative;
  width: 100%;
  overflow: hidden;

  .erp-keel {
    margin: $base-padding;
  }

  .app-main-height {
    min-height: $base-app-main-height;
  }

  /*
   * ★ A2：底部版权行。
   *   不要用纯白底（app-main-container 的白底）+ 1px 虚线实边 ——
   *   在渐变上就是「底部贴了一条白胶带」。
   *   正确做法：容器透明 → 渐变直接到底；分隔线换成一道渐隐的高光；
   *   文字颜色加深（rgba(0,0,0,.45) 在浅色渐变上只有 ~3:1，压到 4.5:1 附近）。
   */
  .footer-copyright {
    box-sizing: border-box;
    min-height: 36px;
    line-height: 36px;
    padding: 0 12px;
    font-size: 12px;
    color: var(--erp-aurora-ink-soft, rgba(29, 36, 54, 0.62));
    text-align: center;
    border-top: 1px solid rgba(38, 51, 84, 0.08);
    background: linear-gradient(
      180deg,
      rgba(255, 255, 255, 0),
      rgba(255, 255, 255, 0.22)
    );

    /* ★ 手机端：页脚收紧，并给 iPhone 底部安全区留位 */
    @media (max-width: 767px) {
      min-height: calc(32px + env(safe-area-inset-bottom, 0px));
      line-height: 32px;
      padding-bottom: env(safe-area-inset-bottom, 0px);
    }
  }
}
</style>
