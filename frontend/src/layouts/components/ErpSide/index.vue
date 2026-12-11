<template>
  <el-scrollbar
    :class="{
      'is-collapse': menuCollapsed,
      'is-drawer': isDrawer,
      'is-drawer-open': drawerOpen,
    }"
    class="side-container erp-glass erp-glass--side"
  >
    <!-- ★ 手机/平板：抽屉顶部的标题 + 关闭按钮（电脑版不渲染） -->
    <div v-if="isDrawer" class="side-drawer__head">
      <span class="side-drawer__title">导航菜单</span>
      <button
        type="button"
        class="side-drawer__close"
        aria-label="关闭菜单"
        @click="closeMobileMenu"
      >
        <Close />
      </button>
    </div>
    <erp-logo />
    <el-menu
      active-text-color="#ffffff"
      background-color="transparent"
      :collapse="menuCollapsed"
      :collapse-transition="false"
      :default-active="activeMenu"
      :default-openeds="defaultOpens"
      text-color="#232a3d"
      mode="vertical"
    >
      <template v-for="route in routes">
        <erp-side-item :full-path="route.path" :item="route" />
      </template>
    </el-menu>
  </el-scrollbar>
</template>

<script setup>
// ★ Vite 迁移改造点：variables.scss 只有 scss 变量、没有实际样式输出，
// Vite 对「无 CSS 输出」的模块不会导出 default，这里改成副作用导入
import "@/styles/variables.scss";
import { computed, watch } from "vue";
import { useRoute } from "vue-router";
import { defaultOopeneds } from "@/config";
import { Close } from "@element-plus/icons-vue";
// ★ ERP 模板改造点：Vuex → Pinia
import { useSettingsStore } from "@/stores/settings";
import { useRoutesStore } from "@/stores/routes";
import { useViewport } from "@/components/erp/useViewport";

defineOptions({
  name: "ErpSide",
});

const settingsStore = useSettingsStore();
const routesStore = useRoutesStore();
const route = useRoute();
const { isDrawer } = useViewport();

const collapse = computed(() => settingsStore.collapse);
/**
 * ★ 抽屉布局（≤1023）时侧栏不再是「图标窄条」——
 *   抽屉拉出来要能看清每一条菜单（和电脑展开态一样）。
 *   所以「折叠成窄条」只在电脑端生效。
 */
const menuCollapsed = computed(() => collapse.value && !isDrawer.value);
const drawerOpen = computed(
  () => isDrawer.value && settingsStore.mobileMenuOpen
);

const closeMobileMenu = () => settingsStore.closeMobileMenu();

const routes = computed(() => routesStore.routes);

const defaultOpens = computed(() => {
  // 使用配置文件中的defaultOopeneds
  return defaultOopeneds;
});

const activeMenu = computed(() => {
  const { meta, path } = route;
  if (meta.activeMenu) {
    return meta.activeMenu;
  }
  return path;
});

// 换页之后自动收起抽屉（手机上选完菜单应该直接看到内容）
watch(
  () => route.fullPath,
  () => {
    if (isDrawer.value) closeMobileMenu();
  }
);
</script>

<style lang="scss" scoped>
/*
 * ★ 侧边栏 = 浅色玻璃（NoteFlow 那种浅色调）
 *   层级：
 *     容器      .erp-glass--side（全局玻璃.scss 定义材质）
 *     菜单项    深墨色文字；hover 是极浅的玻璃高光
 *     选中态    品牌色胶囊（圆角 999px + 品牌色底 + 白字 + 一层同色发光）
 *     子菜单    浅灰层次块（缩进 + 淡背景），父子一眼能分清
 */

.side-container {
  position: fixed;
  top: 0;
  bottom: 0;
  left: 0;
  z-index: $base-z-index;
  width: $base-left-menu-width;
  height: 100vh;
  overflow: hidden;
  /* ★ 侧边栏改成浅色玻璃：**不要在这里写 background** ——
   *   scoped 规则优先级高于全局 .erp-glass--side，写了就把玻璃底色顶没了。 */
  box-shadow: 0 14px 38px rgba(24, 34, 58, 0.14);
  transition: width $base-transition-time;

  &.is-collapse {
    width: $base-left-menu-width-min;
    border-right: 0;

    :deep() {
      .el-menu {
        transition: width $base-transition-time;
      }

      .el-menu--collapse {
        border-right: 0;

        .el-submenu__icon-arrow {
          right: 10px;
          margin-top: -3px;
        }

        .el-menu-item,
        .el-submenu {
          text-align: center;
        }
      }

      /* 折叠态：胶囊留边距会挤掉图标，改成窄胶囊
       *
       * ★ :not(.erp-collapse-trigger) —— 折叠态的子菜单标题现在是自己画的
       *   （ErpSubmenu.vue 里的 GlassPopover 触发器），
       *   外观完全由它自己的 class 决定，这批规则不要去碰它。 */
      .el-menu-item,
      .el-sub-menu__title:not(.erp-collapse-trigger) {
        margin: 2px 6px;
        border-radius: 14px;
      }

      /* 折叠态图标必须严格居中 —— 两条都得清：
       *   ① Element 折叠态自带 padding: 0 20px !important，会把图标顶偏；
       *   ② 图标自己的 margin-right: 8px 在文字被隐藏后仍然占位，
       *      两者叠加，图标在胶囊里整体偏左。
       *   且 .el-menu-item 是 flex 容器，text-align: center 对它无效，
       *   只能靠 justify-content 居中。
       *   ★ margin-right 必须带 !important —— 下面 :deep() 块里那条
       *     .erp-fas-icon { margin-right: 8px } 在源码上更靠后，
       *     同特异性时后写的赢。
       *
       *   ★★ 宽度也必须显式给：.el-sub-menu__title 是 inline 级的 flex，
       *     宽度会收缩到内容宽（实测 24px = 正好一个图标宽），
       *     于是 hover 底色变成一条窄条、图标挤在左上角。
       *     这里按 calc(100% - 12px) 撑满，和一级菜单项对齐。 */
      .el-menu-item,
      .el-sub-menu__title:not(.erp-collapse-trigger) {
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        width: calc(100% - 12px) !important;
        height: 46px !important;
        line-height: 46px !important;
        margin: 2px 6px !important;
        padding: 0 !important;
        border-radius: 14px;
      }

      .erp-fas-icon {
        margin-right: 0 !important;
      }

      /* 折叠态子菜单是弹层展开的，不需要箭头 */
      .el-sub-menu__icon-arrow {
        display: none !important;
      }
    }
  }

  :deep() {
    .el-scrollbar__wrap {
      overflow-x: hidden;
    }

    /* ---- Element Plus 菜单的默认配色（--el-menu-*）整体换成浅色体系 ----
     * ★ 不改这些变量的话，Element 内置的 hover（浅蓝底）与选中态
     *   会残留在深色玻璃上 —— 这正是「改浅色后菜单还是深一块」的根因。 */
    .el-menu {
      --el-menu-bg-color: transparent;
      --el-menu-text-color: var(--erp-side-ink);
      --el-menu-hover-text-color: var(--erp-side-ink-strong);
      --el-menu-active-color: #ffffff;
      --el-menu-hover-bg-color: var(--erp-side-hover-bg);
      --el-menu-active-bg-color: transparent;
      --el-menu-border-color: transparent;
      padding: 8px 0 20px;
      border: 0;
      background: transparent;
    }

    /* ---- 一级菜单项 / 子菜单标题：胶囊形 ----
     * ★ :not(.erp-collapse-trigger) —— 折叠态的子菜单标题是自绘的（ErpSubmenu.vue），
     *   它的外观由自己的 class 定义，这批规则不要去覆盖它。 */
    .el-menu-item,
    .el-sub-menu__title:not(.erp-collapse-trigger) {
      height: 46px;
      line-height: 46px;
      margin: 2px 12px;
      border-radius: 999px;
      color: var(--erp-side-ink);
      transition: background-color 0.25s ease, color 0.25s ease,
        box-shadow 0.25s ease;

      .erp-fas-icon {
        color: var(--erp-side-ink-soft);
        transition: color 0.25s ease;
      }
    }

    /* ---- hover：极浅的玻璃高光，不刺眼 ---- */
    .el-menu-item:hover,
    .el-sub-menu__title:not(.erp-collapse-trigger):hover {
      background-color: var(--erp-side-hover-bg) !important;
      color: var(--erp-side-ink-strong) !important;

      .erp-fas-icon {
        color: var(--erp-side-ink-strong);
      }
    }

    /* ---- 选中态：品牌色胶囊 ---- */
    .el-menu-item.is-active {
      background-color: var(--erp-side-active-bg) !important;
      color: #ffffff !important;
      font-weight: 600;
      box-shadow: 0 6px 16px var(--erp-side-active-glow);

      .erp-fas-icon {
        color: #ffffff;
      }
    }

    /*
     * ★ B1（bug 修复）：选中项 hover 时文字变黑。
     *   根因：Element Plus 内置的 `.el-menu-item:hover:focus`（特异性 0,3,0）
     *   压过了 `.el-menu-item.is-active`（0,2,0）；而本文件 hover 那条规则
     *   写的是深墨色 `!important`，选中态那条也是 `!important` ——
     *   两条特异性相同（都是 .side-container[data-v] + 一个类 + 一个伪类/类），
     *   于是「谁在源码里靠后谁赢」，而 hover 的深墨被选中项点过一次后的
     *   focus 状态重新激活，文字就压在蓝胶囊上变成了黑色。
     *
     *   做法：在本文件 :deep() 块的**最后**补一组更高特异性的选择器，
     *   让「选中 + hover / focus / focus-visible」组合下
     *   依然是白字 + 胶囊底色 + 同色发光。
     */

    /* 展开中的父级（子菜单打开时）*/
    .el-sub-menu.is-active > .el-sub-menu__title {
      color: var(--erp-side-ink-strong);
      font-weight: 600;
    }

    .el-sub-menu__icon-arrow {
      color: var(--erp-side-ink-soft);
    }

    /* ---- 展开的子菜单：浅灰层次块（缩进 + 淡背景）---- */
    .el-menu--inline {
      margin: 6px 12px 10px;
      padding: 6px 0;
      border-radius: 16px;
      background-color: var(--erp-side-sub-bg);
      list-style: none;
    }

    .el-menu--inline .el-menu-item {
      height: 40px;
      line-height: 40px;
      margin: 2px 8px;
      border-radius: 12px;
      color: var(--erp-side-ink-soft);
    }

    .el-menu--inline .el-menu-item:hover {
      color: var(--erp-side-ink-strong) !important;
    }

    .el-menu--inline .el-menu-item.is-active {
      border-radius: 12px;
    }

    /* 图标与文字的间距 */
    .erp-fas-icon {
      margin-right: 8px;
    }

    /*
     * ★ B1 修复规则（放在最后，确保在同特异性下压过上面的 hover 深墨规则）。
     *   选中项在 hover / focus / focus-visible 下必须保持
     *   「白字 + 品牌色胶囊 + 同色发光」。
     */
    .el-menu-item.is-active:hover,
    .el-menu-item.is-active:focus,
    .el-menu-item.is-active:focus-visible,
    .el-menu-item.is-active:hover:focus,
    .el-menu-item.is-active:hover:focus-visible,
    .el-menu--inline .el-menu-item.is-active:hover,
    .el-menu--inline .el-menu-item.is-active:focus {
      background-color: var(--erp-side-active-bg) !important;
      color: #ffffff !important;
      box-shadow: 0 6px 16px var(--erp-side-active-glow) !important;

      .erp-fas-icon {
        color: #ffffff !important;
      }
    }
  }
}

/*
 * ============================================================
 * ★ 手机 / 平板（≤1023px）：侧边栏变「抽屉」
 *
 *   桌面端侧栏是常驻的一列（占 240px）。手机宽只有 375px，
 *   常驻侧栏会把内容挤到只剩 135px —— 所以 ≤1023 时：
 *     - 侧栏默认滑出屏幕（translateX(-100%)）
 *     - 顶栏汉堡按钮点开后滑进来（.is-drawer-open）
 *     - 上面盖一层遮罩（layouts/index.vue 的 .mask），点遮罩收起
 *   ★ 电脑版（>1023）完全不受影响 —— 这段全部在媒体查询里。
 * ============================================================
 */
@media (max-width: 1023px) {
  .side-container {
    /* !important：压过上面 .side-container.is-collapse 的窄条宽度 */
    width: 268px !important;
    max-width: 84vw;
    height: 100vh;
    height: 100dvh;
    transform: translateX(-100%);
    transition: transform 0.28s cubic-bezier(0.4, 0, 0.2, 1);
    box-shadow: none;
    border-right: 0;

    &.is-drawer-open {
      transform: translateX(0);
      box-shadow: 12px 0 34px rgba(24, 34, 58, 0.2);
    }

    /* 抽屉里每一条菜单都要够高（≥44px），文字不挤 */
    :deep() {
      .el-menu-item,
      .el-sub-menu__title:not(.erp-collapse-trigger) {
        height: 46px;
        line-height: 46px;
        margin: 2px 10px;
        border-radius: 12px;
      }

      /* 抽屉顶部的 logo 链接：原来只有 19px 高，手指点不准 */
      .logo-container-vertical a {
        display: inline-flex;
        align-items: center;
        min-height: 44px;
      }
    }
  }

  /* 抽屉顶部：标题 + 关闭按钮 */
  .side-drawer__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 52px;
    padding: 0 12px 0 16px;
    border-bottom: 1px solid rgba(38, 51, 84, 0.08);
  }

  .side-drawer__title {
    font-size: 14px;
    font-weight: 600;
    color: var(--erp-side-ink-strong);
    letter-spacing: 0.5px;
  }

  /* 关闭按钮的可点范围必须 ≥44×44 */
  .side-drawer__close {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: 12px;
    background: transparent;
    color: var(--erp-side-ink-soft);
    cursor: pointer;
    transition: background-color 0.2s ease;

    &:hover {
      background: var(--erp-side-hover-bg);
      color: var(--erp-side-ink-strong);
    }

    svg {
      width: 18px;
      height: 18px;
    }
  }
}
</style>
