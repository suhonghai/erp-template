<template>
  <div id="tabs-container" class="tabs-container erp-glass">
    <el-tabs
      v-model="tabActive"
      class="tabs-content"
      type="card"
      @tab-click="handleTabClick"
      @tab-remove="handleTabRemove"
    >
      <el-tab-pane
        v-for="item in visitedRoutes"
        :key="item.path"
        :closable="!isAffix(item)"
        :name="item.path"
      >
        <template #label>
          <el-icon v-if="getTabIcon(item)" class="tab-icon">
            <component :is="getTabIcon(item)"></component>
          </el-icon>
          <span>{{ item.meta.title }}</span>
        </template>
      </el-tab-pane>
    </el-tabs>

    <erp-dropdown @command="handleCommand">
      <!--
        ★ 触发器不能折行：
          窄屏（393px）下标签栏本来就挤，「更多操作」被折成两行
          （h=31 / 行高 14）会既难看又占高度。
      -->
      <span class="tabs-more-trigger">
        更多操作
        <el-icon class="el-icon--right"><arrow-down /></el-icon>
      </span>
      <template #dropdown>
        <el-dropdown-menu class="tabs-more">
          <el-dropdown-item command="closeOtherstabs">
            <el-icon><circle-close /></el-icon>
            关闭其他
          </el-dropdown-item>
          <el-dropdown-item command="closeLefttabs">
            <el-icon><back /></el-icon>
            关闭左侧
          </el-dropdown-item>
          <el-dropdown-item command="closeRighttabs">
            <el-icon><right /></el-icon>
            关闭右侧
          </el-dropdown-item>
          <el-dropdown-item command="closeAlltabs">
            <el-icon><remove /></el-icon>
            关闭全部
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </erp-dropdown>
  </div>
</template>

<script>
import path from "path";
// ★ 用 Pinia（Options API 组件用 setup() 取出 store 实例）
import { useTabsBarStore } from "@/stores/tabsBar";
import { useRoutesStore } from "@/stores/routes";
import {
  ArrowDown,
  CircleClose,
  Back,
  Right,
  Remove,
  Document,
  HomeFilled,
  User,
  UserFilled,
  Setting,
  TrendCharts,
  Grid,
  FolderOpened,
  List,
  Odometer,
} from "@element-plus/icons-vue";
import ErpDropdown from "@/components/erp/ErpDropdown.vue";

export default {
  name: "ErpTabs",
  setup() {
    const tabsBarStore = useTabsBarStore();
    const routesStore = useRoutesStore();
    return { tabsBarStore, routesStore };
  },
  components: {
    ErpDropdown,
    ArrowDown,
    CircleClose,
    Back,
    Right,
    Remove,
    Document,
    HomeFilled,
    User,
    UserFilled,
    Setting,
    TrendCharts,
    Grid,
    FolderOpened,
    List,
    Odometer,
  },
  data() {
    return {
      affixtabs: [],
      tabActive: "",
    };
  },

  computed: {
    visitedRoutes() {
      return this.tabsBarStore.visitedRoutes;
    },
    routes() {
      return this.routesStore.routes;
    },
  },
  watch: {
    $route: {
      handler(route) {
        this.inittabs();
        this.addtabs();
        let tabActive = "";
        this.visitedRoutes.forEach((item, index) => {
          if (item.path === this.$route.path) {
            tabActive = item.path;
          }
        });
        this.tabActive = tabActive;
      },
      immediate: true,
    },
  },
  mounted() {
    //console.log(this.visitedRoutes);
  },
  methods: {
    async handleTabRemove(tabActive) {
      let view;
      this.visitedRoutes.forEach((item, index) => {
        if (tabActive == item.path) {
          view = item;
        }
      });
      const visitedRoutes = await this.tabsBarStore.delVisitedRoute(view);
      if (this.isActive(view)) {
        this.toLastTag(visitedRoutes, view);
      }
    },
    handleTabClick(tab) {
      const route = this.visitedRoutes.filter((item, index) => {
        if (tab.index == index) return item;
      })[0];
      if (this.$route.path !== route.path) {
        this.$router.push({
          path: route.path,
          query: route.query,
          fullPath: route.fullPath,
        });
      } else {
        return false;
      }
    },
    isActive(route) {
      return route.path === this.$route.path;
    },
    isAffix(tag) {
      return tag.meta && tag.meta.affix;
    },
    filterAffixtabs(routes, basePath = "/") {
      let tabs = [];
      routes.forEach((route) => {
        if (route.meta && route.meta.affix) {
          const tagPath = path.resolve(basePath, route.path);
          tabs.push({
            fullPath: tagPath,
            path: tagPath,
            name: route.name,
            meta: { ...route.meta },
          });
        }
        if (route.children) {
          const temptabs = this.filterAffixtabs(route.children, route.path);
          if (temptabs.length >= 1) {
            tabs = [...tabs, ...temptabs];
          }
        }
      });
      return tabs;
    },
    inittabs() {
      const affixtabs = (this.affixtabs = this.filterAffixtabs(this.routes));
      for (const tag of affixtabs) {
        if (tag.name) {
          this.tabsBarStore.addVisitedRoute(tag);
        }
      }
    },
    addtabs() {
      const { name } = this.$route;
      if (name) {
        this.tabsBarStore.addVisitedRoute(this.$route);
      }
      return false;
    },
    handleCommand(command) {
      switch (command) {
        case "refreshRoute":
          this.refreshRoute();
          break;
        case "closeOtherstabs":
          this.closeOtherstabs();
          break;
        case "closeLefttabs":
          this.closeLefttabs();
          break;
        case "closeRighttabs":
          this.closeRighttabs();
          break;
        case "closeAlltabs":
          this.closeAlltabs();
          break;
      }
    },
    async refreshRoute() {
      // Vue 3不再支持$baseEventBus，这里需要替代方案
      // 可以考虑使用mitt或tiny-emitter作为事件总线
      // 这里暂时注释掉
      // this.$baseEventBus.$emit('reloadrouter-view')
    },
    async closeSelectedTag(view) {
      const visitedRoutes = await this.tabsBarStore.delVisitedRoute(view);
      if (this.isActive(view)) {
        this.toLastTag(visitedRoutes, view);
      }
    },
    async closeOtherstabs() {
      const view = await this.toThisTag();
      await this.tabsBarStore.delOthersVisitedRoute(view);
    },
    async closeLefttabs() {
      const view = await this.toThisTag();
      await this.tabsBarStore.delLeftVisitedRoute(view);
    },
    async closeRighttabs() {
      const view = await this.toThisTag();
      await this.tabsBarStore.delRightVisitedRoute(view);
    },
    async closeAlltabs() {
      const view = await this.toThisTag();
      const visitedRoutes = await this.tabsBarStore.delAllVisitedRoutes();
      if (this.affixtabs.some((tag) => tag.path === view.path)) {
        return;
      }
      this.toLastTag(visitedRoutes, view);
    },
    toLastTag(visitedRoutes, view) {
      const latestView = visitedRoutes.slice(-1)[0];
      if (latestView) {
        this.$router.push(latestView);
      } else {
        this.$router.push("/");
      }
    },
    async toThisTag() {
      const view = this.visitedRoutes.filter((item, index) => {
        if (item.path === this.$route.fullPath) {
          return item;
        }
      })[0];
      if (this.$route.path !== view.path) this.$router.push(view);
      return view;
    },
    getTabIcon(item) {
      // 将FontAwesome图标映射到Element Plus图标
      if (item.meta && item.meta.icon) {
        // 简单的图标名映射，可以根据需要扩展
        const iconMap = {
          home: "HomeFilled",
          user: "User",
          users: "UserFilled",
          cog: "Setting",
          "chart-line": "TrendCharts",
          table: "Grid",
          tree: "FolderOpened",
          code: "Document",
          list: "List",
          "tachometer-alt": "Odometer",
          "times-circle": "CircleClose",
          "arrow-alt-circle-left": "Back",
          "arrow-alt-circle-right": "Right",
          ban: "Remove",
          // 可以添加更多映射
        };

        return iconMap[item.meta.icon] || "Document";
      }

      return null;
    },
  },
};
</script>

<style lang="scss" scoped>
.tabs-container {
  position: relative;
  box-sizing: border-box;
  display: flex;
  align-content: center;
  align-items: center;
  justify-content: space-between;
  height: 54px;
  padding-right: $base-padding;
  padding-left: $base-padding;
  user-select: none;
  /* ★ 标签栏改成液态玻璃：模糊/半透明/描边统一交给 .erp-glass，
   *   这里**不要写 background**（scoped 优先级更高，会把玻璃底色顶掉）。 */

  :deep(.fold-unfold) {
    margin-right: $base-padding;
  }

  .tabs-content {
    position: relative;
    width: calc(100% - 90px);
    height: $base-tag-item-height;

    :deep(.el-tabs__nav-next),
    :deep(.el-tabs__nav-prev) {
      height: $base-tag-item-height;
      line-height: $base-tag-item-height;
      color: rgba(0, 0, 0, 0.6);
      background: rgba(255, 255, 255, 0.6);
      border: 1px solid rgba(255, 255, 255, 0.8);
      border-radius: 12px;
      transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);

      &:hover {
        color: rgba(0, 0, 0, 0.8);
        background: rgba(255, 255, 255, 0.8);
        border-color: rgba(255, 255, 255, 1);
        transform: translateY(-1px);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1), 0 2px 4px rgba(0, 0, 0, 0.05);
      }
    }

    :deep(.el-tabs__header) {
      border-bottom: 0;

      .el-tabs__nav {
        border: 0;
      }

      .el-tabs__item {
        position: relative;
        box-sizing: border-box;
        height: $base-tag-item-height;
        margin-right: 8px;
        margin-top: 3px;
        padding: 0 20px;
        line-height: $base-tag-item-height;
        border: 1px solid $base-color-default;
        color: $base-color-default;
        border-radius: 5px;
        transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        overflow: hidden;

        .tab-icon {
          margin-right: 6px;
          font-size: 12px;
        }

        &::before {
          content: "";
          position: absolute;
          top: 0;
          left: -100%;
          width: 100%;
          height: 100%;
          background: linear-gradient(
            90deg,
            transparent,
            rgba(255, 255, 255, 0.2),
            transparent
          );
          transition: left 0.6s cubic-bezier(0.4, 0, 0.2, 1);
        }

        &:hover {
          color: rgba(255, 255, 255, 0.95);
          background: $base-color-default;
          border-color: $base-color-default;

          &::before {
            left: 100%;
          }
        }

        &.is-active {
          color: rgba(255, 255, 255, 0.95);
          background: $base-color-default;
          border-color: $base-color-default;
        }

        .el-icon-close {
          position: relative;
          margin-left: 8px;
          font-size: 12px;
          color: rgba(255, 255, 255, 0.7);
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
          border-radius: 5px;
          padding: 2px;

          &:hover {
            color: rgba(255, 255, 255, 0.9);
            background: rgba(255, 255, 255, 0.2);
            transform: scale(1.2);
          }
        }
      }
    }
  }

  /* 「更多操作」下拉触发器 */
  .tabs-more-trigger {
    display: inline-flex;
    align-items: center;
    cursor: pointer;
    white-space: nowrap;
    flex: 0 0 auto;
  }

  .more {
    position: relative;
    display: flex;
    align-content: center;
    align-items: center;
    padding: 8px 16px;
    color: rgba(0, 0, 0, 0.7);
    background: rgba(255, 255, 255, 0.6);
    border: 1px solid rgba(255, 255, 255, 0.8);
    border-radius: 16px;
    cursor: pointer;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);

    &:hover {
      color: rgba(0, 0, 0, 0.9);
      background: rgba(255, 255, 255, 0.8);
      border-color: rgba(255, 255, 255, 1);
      transform: translateY(-1px);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1), 0 2px 4px rgba(0, 0, 0, 0.05);
    }

    &:active {
      transform: translateY(0);
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
    }
  }
}

// 响应式设计
@media (max-width: 768px) {
  .tabs-container {
    padding: 0 12px;

    .more {
      padding: 6px 12px;
      font-size: 12px;
    }

    .tabs-more-trigger {
      font-size: 12px;
    }
  }
}

/*
 * ★ 手机 / 平板（≤1023）：标签栏
 *
 *   - 标签一行左右滑（当前标签自动滚到可见位置），不换行；
 *   - 标签本身和「更多操作」的可点范围都撑到 ≥44px。
 *   ★ 断点取 1023 而不是 767：平板也是「手指操作」，
 *     34px 高的标签在平板上一样按不准。
 */
@media (max-width: 1023px) {
  .tabs-container {
    height: 52px;
    padding: 0 8px;

    /*
     * ★ 手机端再压一档（≤767）：标签栏 48px。
     *   标签本身 44px 高，标签栏留 4px 上下呼吸，标签不会顶满整条栏。
     */
    @media (max-width: 767px) {
      height: 48px;
    }

    .tabs-content {
      /*
       * ★ 让标签条自己占剩下的宽度。
       *   宽度不能写死：按「更多操作」只有 60px 去算，
       *   但它实际有 88px —— 两者加起来超出屏幕，「更多操作」被挤出可视区。
       *   用 flex 自适应：标签条 flex:1（不够就横向滚），
       *   「更多操作」固定不缩。
       */
      flex: 1 1 auto;
      min-width: 0;
      width: auto;
      /* ★ 标签条本身跟标签一样高（44px），否则标签会溢出标签条 */
      height: 44px;

      /*
       * ★ 手机 / 平板：给标签条让出箭头的位置
       *
       *   Element 的滚动箭头是**浮在标签条上**的，标签从它底下划过去，
       *   看着就是「箭头压在标签上」（用户反馈过两次）。
       *   这里左右各留 30px（箭头 26 + 4 间距）→ 标签永远不会停在箭头底下。
       *   ★ 箭头本身的外观**不动**（保持那块白玻璃小方块），
       *     只调尺寸，让它跟标签一样高、上下对齐。
       */
      :deep(.el-tabs__header .el-tabs__nav-wrap.is-scrollable) {
        padding-left: 30px !important;
        padding-right: 30px !important;
      }

      :deep(.el-tabs__header .el-tabs__nav-prev),
      :deep(.el-tabs__header .el-tabs__nav-next) {
        box-sizing: border-box;
        width: 26px;
        /* 和标签一样高，箭头才不会和标签错开 */
        height: 44px;
        line-height: 44px;
      }

      /*
       * 同上：层级要和电脑版那条一样，才能压过它。
       *
       * ★ 标签高度 44px（手机 / 平板都算手指操作）：
       *   手指的可点范围建议 ≥44×44，36px 的标签在平板上按不准。
       *   ★ 标签条宽度不够时靠「横向滚动 + 箭头」解决，
       *   不用再靠压低标签高度来换宽度。
       */
      :deep(.el-tabs__header .el-tabs__item) {
        height: 44px;
        line-height: 44px;
        padding: 0 10px;
        margin-right: 6px;
        margin-top: 0;
        border-radius: 10px;
        font-size: 12px;
      }
    }

    /* 「更多操作」触发器：只有 66×12，手指根本点不准 */
    .tabs-more-trigger {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 44px;
      height: 44px;
      padding: 0 10px;
      border-radius: 12px;
      /*
       * ★ 透明底 —— 给白玻璃方块的话，压在主题色标签栏上很扎眼，
       *   跟顶栏那些「无底图标」也不是一套语言。
       */
      background: transparent;
      border: 1px solid transparent;
      transition: background-color 0.2s ease;

      &:hover {
        background: rgba(255, 255, 255, 0.45);
      }
    }
  }
}

/*
 * ★ 手机端（≤767）：标签再收窄一档
 *
 *   375 宽下实测：标签条可视区只有 215px，而一个标签（图标+4个字+内边距）
 *   要 94~108px —— 三个标签根本放不下，于是标签条横向溢出，
 *   箭头浮上来压在标签上（用户反馈「重叠了、宽度也很大」）。
 *
 *   对策：
 *   ① 去掉标签前的图标（标题文字已经够表意，图标在侧边栏里已经有了）
 *      → 一个标签缩到 ~66px，三个正好放得下，箭头根本不出现；
 *   ② 左右内边距收到 8px、间距 4px。
 */
@media (max-width: 767px) {
  .tabs-container {
    .tabs-content {
      :deep(.el-tabs__header .el-tabs__item) {
        padding: 0 8px;
        margin-right: 4px;
      }

      /* 手机上去掉标签前的图标 */
      :deep(.el-tabs__header .el-tabs__item .tab-icon) {
        display: none !important;
      }
    }
  }
}
</style>
