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
        :closable="canCloseTab(item)"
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

    <!--
      ★ placement 用 bottom-end（不是默认的 bottom-start）：
        触发器在标签栏最右端，bottom-start 会让面板右缘正好贴死视口右缘，
        12px 的右下圆角被视口切掉，看上去就是「直角的方块」，
        跟面板自己另一侧的圆角对不齐（用户反馈过）。
        bottom-end 让面板右缘对齐触发器右缘，往左收进视口内，圆角完整。
    -->
    <erp-dropdown placement="bottom-end" @command="handleCommand">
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
      if (!view) return;
      // 只剩一个标签时：首页禁止关闭；其他页面允许关闭（关掉后 toLastTag 会回首页）
      if (this.visitedRoutes.length <= 1 && this.isHomeTag(view)) return;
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
    isHomeTag(tag) {
      const p = (tag && tag.path) || "";
      return p === "/" || p === "/index";
    },
    canCloseTab(tag) {
      if (this.isAffix(tag)) return false;
      if (this.visitedRoutes.length > 1) return true;
      // 只剩最后一个标签：首页不可关闭，其他页面可关闭（关闭后跳回首页）
      return !this.isHomeTag(tag);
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
    padding: 0 8px;

    /*
     * ★ 手机端标签栏 48px（标签本体 44px 高 + 上下各 2px）。
     *   平板档（768~1023）沿用 PC 的标签尺寸，不再放大。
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
      /* ★ 标签条高度与标签一致（与 PC 相同 34px） */
      height: $base-tag-item-height;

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
        height: $base-tag-item-height;
        line-height: $base-tag-item-height;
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
        height: $base-tag-item-height;
        line-height: $base-tag-item-height;
        padding: 0 16px;
        margin-right: 6px;
        margin-top: 3px;
        border-radius: 8px;
        font-size: 12px;
      }
    }

    /* 「更多操作」触发器：只有 66×12，手指根本点不准 */
    .tabs-more-trigger {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      height: $base-tag-item-height;
      padding: 0 10px;
      border-radius: 8px;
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
      /* 手机端标签可点区保持 44px 高（视觉胶囊由 ::after 压到 32px） */
      height: 44px;

      :deep(.el-tabs__header .el-tabs__nav-prev),
      :deep(.el-tabs__header .el-tabs__nav-next) {
        height: 44px;
        line-height: 44px;
      }

      /*
       * ★ 手机端标签胶囊压扁：视觉 32px，热区仍 44px
       *
       *   标签本体（.el-tabs__item）保持 44px 高 —— 它是**可点区**，
       *   手指下限不能降。
       *   真正「看得见的胶囊」是它里面的 ::after 伪元素，
       *   这里把它从 44px 缩到 32px，并垂直居中。
       *   → 视觉矮了，但按得到的还是 44px。
       *
       *   ⚠️ 必须用 ::after 而不是直接改 item 的 height：
       *      item 一改矮，热区也跟着没了。
       */
      :deep(.el-tabs__header .el-tabs__item) {
        height: 44px;
        line-height: 44px;
        padding: 0 8px;
        margin-right: 4px;
        margin-top: 0;
        border-radius: 10px;
        /* item 本身透明，胶囊交给 ::after 画 */
        border-color: transparent;
        background: transparent;
        /*
         * ★ 必须把 item 上的 backdrop-filter 关掉：
         *   基础规则给 item 加了 `backdrop-filter: blur(10px)`，
         *   而 item 有 border-radius → 模糊区是一个 44px 高的圆角块。
         *   item 背景一透明，这块模糊就直接露出标签栏的白色玻璃底，
         *   在绿色胶囊后面糊出一坨白边（用户反馈「tab 后面有白色的背景」）。
         *   玻璃效果挪到下面的 ::after 胶囊上，尺寸就跟着胶囊走了。
         */
        backdrop-filter: none;
        -webkit-backdrop-filter: none;

        /* 看得见的胶囊：32px 高，垂直居中 */
        &::after {
          content: "";
          position: absolute;
          left: 0;
          right: 0;
          top: 50%;
          height: 32px;
          transform: translateY(-50%);
          box-sizing: border-box;
          border: 1px solid $base-color-default;
          border-radius: 10px;
          background: transparent;
          backdrop-filter: blur(10px);
          -webkit-backdrop-filter: blur(10px);
          pointer-events: none;
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }

        /* 扫光也要跟着压扁，否则会溢出胶囊 */
        &::before {
          top: 50%;
          height: 32px;
          transform: translateY(-50%);
        }

        &:hover {
          /* 原规则会把整个 44px 的 item 涂满 —— 手机端只涂 32px 的胶囊 */
          background: transparent;
          border-color: transparent;
        }

        &:hover::after {
          background: $base-color-default;
          border-color: $base-color-default;
        }

        &.is-active {
          background: transparent;
          /* 基础规则的 .is-active 特异性更高（多了 .is-active），
             必须在这里显式把边框也清掉，否则 44px 的 item 会套一圈蓝框 */
          border-color: transparent;

          &::after {
            background: $base-color-default;
            border-color: $base-color-default;
          }
        }

        /* 文字和关闭按钮压在胶囊之上 */
        > span,
        .is-icon-close {
          position: relative;
          z-index: 1;
        }
      }

      /* 手机上去掉标签前的图标 */
      :deep(.el-tabs__header .el-tabs__item .tab-icon) {
        display: none !important;
      }
    }

    /*
     * ★ 「更多操作」触发器同样压扁：视觉 32px，热区仍 44px
     *
     *   和标签胶囊一个道理 —— 元素本体 44px 是热区（手指下限），
     *   但视觉上只占 32px。
     *   这里用 ::after 往上往下各扩 6px，把点击热区撑回 44px，
     *   透明、无背景，所以看不出多出来的那圈。
     */
    .tabs-more-trigger {
      position: relative;
      height: 32px;
      padding: 0 8px;
      border-radius: 10px;

      &::after {
        content: "";
        position: absolute;
        left: 0;
        right: 0;
        top: -6px;
        bottom: -6px;
      }
    }
  }
}
</style>
