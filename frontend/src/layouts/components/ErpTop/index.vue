<template>
  <!--
    ★ 横向布局的顶栏 = **浅色玻璃**（.erp-glass），跟纵向布局的顶栏
      （.nav-container.erp-glass）同一套材质 —— 之前这里是 .erp-glass--dark
      （近黑玻璃），压在浅色极光底板上就是「贴了一条黑胶带」。
      墨色（菜单 / 图标 / 头像）全部走 --erp-top-* 变量，见 styles/horizontal-top.scss。
  -->
  <div class="top-container erp-glass">
    <div class="erp-main">
      <el-row :gutter="15">
        <el-col :lg="6" :md="6" :sm="6" :xl="6" :xs="6">
          <erp-logo />
        </el-col>
        <el-col :lg="12" :md="12" :sm="12" :xl="12" :xs="12">
          <el-menu
            active-text-color="var(--erp-top-active-ink)"
            background-color="transparent"
            :collapse="collapse"
            :collapse-transition="false"
            :default-active="activeMenu"
            :default-openeds="defaultOpens"
            text-color="var(--erp-top-ink)"
            menu-trigger="hover"
            mode="horizontal"
            popper-class="erp-sub-menu-popper"
          >
            <template v-for="route in routes">
              <erp-side-item
                v-if="!route.hidden"
                :key="route.path"
                :full-path="route.path"
                :item="route"
              />
            </template>
          </el-menu>
        </el-col>
        <el-col :lg="6" :md="6" :sm="6" :xl="6" :xs="6">
          <div class="right-panel">
            <div class="right-menu">
              <erp-full-screen @refresh="refreshRoute" />
              <erp-theme class="hidden-md-and-down" />
              <el-icon
                :class="{ 'is-pulsing': pulse }"
                title="重载路由"
                @click="refreshRoute"
              >
                <Refresh />
              </el-icon>
            </div>
            <erp-avatar />
          </div>
        </el-col>
      </el-row>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onBeforeUnmount } from "vue";
import { useRoute } from "vue-router";
// ★ ERP 模板改造点：Vuex → Pinia
import { useRoutesStore } from "@/stores/routes";
import { useTabsBarStore } from "@/stores/tabsBar";
import { useSettingsStore } from "@/stores/settings";
// ★ Vite 迁移改造点：variables.scss 只有 scss 变量、没有实际样式输出，
// Vite 对「无 CSS 输出」的模块不会导出 default，这里改成副作用导入
import "@/styles/variables.scss";
import { Refresh } from "@element-plus/icons-vue";

defineOptions({
  name: "ErpTop",
});

const routesStore = useRoutesStore();
const tabsBarStore = useTabsBarStore();
const settingsStore = useSettingsStore();
const route = useRoute();

// 响应式数据
const pulse = ref(false);
const menuTrigger = ref("hover");
let timeOutID = null;

// 计算属性
const routes = computed(() => routesStore.routes);
const visitedRoutes = computed(() => tabsBarStore.visitedRoutes);
const collapse = computed(() => settingsStore.collapse);
const defaultOpens = computed(() => []);

const activeMenu = computed(() => {
  const { meta, path } = route;
  if (meta.activeMenu) {
    return meta.activeMenu;
  }
  return path;
});

// 方法
const refreshRoute = async () => {
  window.$eventBus.emit("reload-router-view");
  pulse.value = true;
  timeOutID = setTimeout(() => {
    pulse.value = false;
  }, 1000);
};

// 生命周期钩子
onBeforeUnmount(() => {
  clearTimeout(timeOutID);
});
</script>

<style lang="scss" scoped>
.top-container {
  display: flex;
  align-items: center;
  justify-items: flex-end;
  height: $base-top-bar-height;
  /* ★ 顶栏改成液态玻璃：**不要在这里写 background** ——
   *   本地 scoped 规则的优先级高于全局 .erp-glass，
   *   任何 background 声明（包括 transparent 简写）都会把玻璃底色顶掉，
   *   面板就变成完全透明 → 文字压在浅色背景上，看不清。 */
  width: 100%;

  /* ★ 顶栏里的图标走全局变量（styles/nav-icons.scss 里
   *   .top-container 声明 --erp-nav-ink / --erp-nav-icon-bg 等），
   *   这里不再重复写死 —— 单一来源，改一处全局生效。
   *   实测变量继承链是通的（getComputedStyle 能取到 --erp-nav-ink）。 */

  .is-pulsing {
    animation: pulse 1s infinite;
  }

  @keyframes pulse {
    0% {
      transform: scale(1);
    }
    50% {
      transform: scale(1.2);
    }
    100% {
      transform: scale(1);
    }
  }

  .erp-main {
    /* 同上：不能写 background，否则会盖住父级玻璃 */
    width: 100%;
    padding: 0 15px;

    :deep() {
      .el-menu {
        &.el-menu--horizontal {
          display: flex;
          align-items: center;
          justify-content: center;
          height: $base-top-bar-height;
          border-bottom: 0 solid transparent !important;

          .el-menu-item,
          .el-submenu__title {
            padding: 0 15px;
          }

          @media only screen and (max-width: 767px) {
            .el-menu-item,
            .el-submenu__title {
              padding: 0 8px;
            }

            li:nth-child(4),
            li:nth-child(5) {
              display: none !important;
            }
          }

          > .el-menu-item {
            height: $base-top-bar-height;
            line-height: $base-top-bar-height;
          }

          > .el-submenu {
            .el-submenu__title {
              height: $base-top-bar-height;
              line-height: $base-top-bar-height;
            }
          }
        }

        svg {
          width: 1rem;
          margin-right: 3px;
        }

        &--horizontal {
          .el-menu {
            .el-menu-item,
            .el-submenu__title {
              height: $base-menu-item-height;
              line-height: $base-menu-item-height;
            }
          }

          .el-submenu,
          .el-menu-item {
            &.is-active {
              /* ★ 选中态跟着主题走：用 --erp-top-active
                 （= 主题的选中胶囊色，applyThemeField() 换主题时一起改写），
                 不再用写死的 $base-color-blue —— 换到绿/金主题时
                 那条蓝线会原地不动，跟整页配色打架。 */
              background-color: transparent !important;
              border-bottom: 3px solid var(--erp-top-active) !important;

              .el-submenu__title {
                border-bottom: 0 solid transparent !important;
              }
            }
          }

          > .el-menu-item {
            .el-tag {
              margin-top: calc(#{$base-top-bar-height} / 2 - 7.5px);
              margin-left: 5px;
            }

            @media only screen and (max-width: 1199px) {
              .el-tag {
                display: none;
              }
            }

            &.is-active {
              background-color: transparent !important;
              border-bottom: 3px solid var(--erp-top-active) !important;
            }
          }
        }
      }
    }
  }

  .right-panel {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    height: $base-top-bar-height;
    width: 100%;

    .right-menu {
      display: flex;
      align-items: center;
      margin-right: 10px;
    }

    :deep() {
      /* ★ 顶栏现在是浅色玻璃 —— 这里的文字/图标必须换成深墨，
         否则白字压在浅色玻璃上完全看不见。
         墨色走 --erp-top-* 变量（styles/horizontal-top.scss）。 */
      .username,
      .user-role {
        color: var(--erp-top-ink);
      }

      .username + i {
        color: var(--erp-top-ink);
      }

      /* ★ 带 .nav-icon 的图标（全屏 / 主题）：尺寸由全局 nav-icons.scss
         统一管（20×20），这里只管颜色 —— 纵向顶栏也是这个结构。 */
      .nav-icon {
        color: var(--erp-top-ink);
        fill: currentColor;
      }

      /* ★ 裸 el-icon（重载路由）：必须显式给盒子。
         之前这里是一条兜底的 `svg { width: 1em; margin-right: 15px; ... }`，
         结果 svg 在 flex 容器里被压成 **0 宽** —— 图标整个看不见
         （纵向顶栏有这个按钮，横向没有，两套布局对不上）。
         现在给 el-icon 一个固定盒子，svg 按 1em 走。 */
      .el-icon {
        width: 20px;
        height: 20px;
        margin-right: 15px;
        font-size: 18px;
        color: var(--erp-top-ink);
        cursor: pointer;

        svg {
          width: 1em;
          height: 1em;
          fill: currentColor;
        }
      }

      button {
        svg {
          margin-right: 0;
          color: var(--erp-top-ink);
          cursor: pointer;
          fill: currentColor;
        }
      }

      .el-badge {
        margin-right: 15px;
      }
    }
  }
}

@media (max-width: 992px) {
  .top-container {
    .erp-main {
      .el-menu--horizontal {
        justify-content: flex-start;
      }
    }

    .right-panel {
      .right-menu {
        margin-right: 5px;
      }

      :deep() {
        svg {
          margin-right: 8px;
        }
      }
    }
  }
}

/*
 * ============================================================
 * ★ B3：横向布局的子菜单浮层（el-menu--popup）
 *
 *   这里只保留一个「作用域锚点」：el-menu 上的 popper-class="erp-sub-menu-popper"。
 *   具体的玻璃材质规则搬到了 src/styles/glass-popover.scss（全局文件），
 *   因为 scoped 的 :global() 在逗号分隔的多个选择器里嵌套子选择器时，
 *   Vue 的 scoped 编译器会把子选择器错误地提升到外层 —— 之前就踩过这个坑。
 * ============================================================
 */
</style>
