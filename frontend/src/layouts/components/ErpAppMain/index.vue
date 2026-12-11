<template>
  <div v-if="routerView" class="app-main-container">
    <!-- ★ ERP 模板改造点：删掉了 GitHub 角标组件（ErpGithubCorner）——
         那是原作者的推广入口，ERP 交付物里不该带别人的 GitHub 链接 -->
    <transition mode="out-in" name="fade-transform">
      <keep-alive :include="cachedRoutes" :max="keepAliveMaxNum">
        <router-view :key="key" class="app-main-height" />
      </keep-alive>
    </transition>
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
// ★ ERP 模板改造点：Vuex → Pinia（Options API 组件用 setup() 取出 store 实例）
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
        if (!item.meta.noKeepAlive) {
          cachedRoutesArr.push(item.name);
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
        if ("mobile" === this.device) this.foldSideBar();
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
    foldSideBar() {
      this.settingsStore.foldSideBar();
    },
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
   *   原来是纯白底（app-main-container 的白底）+ 1px 虚线实边 ——
   *   在渐变上就是「底部贴了一条白胶带」。
   *   现在：容器透明 → 渐变直接到底；分隔线换成一道渐隐的高光；
   *   文字颜色加深（rgba(0,0,0,.45) 在浅色渐变上只有 ~3:1，压到 4.5:1 附近）。
   */
  .footer-copyright {
    min-height: 55px;
    line-height: 55px;
    color: rgba(29, 36, 54, 0.62);
    text-align: center;
    border-top: 1px solid rgba(38, 51, 84, 0.08);
    background: linear-gradient(
      180deg,
      rgba(255, 255, 255, 0),
      rgba(255, 255, 255, 0.28)
    );
  }
}
</style>
