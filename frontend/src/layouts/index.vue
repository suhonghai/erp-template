<template>
  <div :class="classObj" class="erp-layout-wrapper">
    <div
      v-if="'horizontal' === layout"
      :class="{
        fixed: header === 'fixed',
        'no-tabs-bar': tabsBar === 'false' || tabsBar === false,
      }"
      class="layout-container-horizontal"
    >
      <div :class="header === 'fixed' ? 'fixed-header' : ''">
        <erp-top />
        <div
          v-if="tabsBar === 'true' || tabsBar === true"
          :class="{ 'tag-view-show': tabsBar }"
        >
          <el-scrollbar>
            <erp-tabs />
          </el-scrollbar>
        </div>
      </div>
      <div class="erp-main main-padding">
        <erp-ad />
        <erp-app-main />
      </div>
    </div>
    <div
      v-else
      :class="{
        fixed: header === 'fixed',
        'no-tabs-bar': tabsBar === 'false' || tabsBar === false,
      }"
      class="layout-container-vertical"
    >
      <div
        v-if="isDrawer && mobileMenuOpen"
        class="mask"
        @click="closeMobileMenu"
      />
      <erp-side />
      <div :class="collapse ? 'is-collapse-main' : ''" class="erp-main">
        <div :class="header === 'fixed' ? 'fixed-header' : ''">
          <erp-nav />
          <erp-tabs v-if="tabsBar === 'true' || tabsBar === true" />
        </div>
        <erp-ad />
        <erp-app-main />
      </div>
    </div>
    <el-backtop />
  </div>
</template>

<script setup>
import { ref, computed, onBeforeMount, onBeforeUnmount, onMounted, nextTick } from "vue";
import { tokenName } from "@/config";
// ★ ERP 模板改造点：Vuex → Pinia
import { useSettingsStore } from "@/stores/settings";
import { useViewport } from "@/components/erp/useViewport";

const settingsStore = useSettingsStore();
const { isDrawer } = useViewport();

const oldLayout = ref("");
const controller = ref(new window.AbortController());
let timeOutID = null;

const layout = computed(() => settingsStore.layout);
const tabsBar = computed(() => settingsStore.tabsBar);
const collapse = computed(() => settingsStore.collapse);
const header = computed(() => settingsStore.header);
const device = computed(() => settingsStore.device);
/** 手机端抽屉菜单是否展开 */
const mobileMenuOpen = computed(() => settingsStore.mobileMenuOpen);

const classObj = computed(() => {
  return {
    mobile: device.value === "mobile",
    // ★ 手机适配：≤1023 时侧边栏收进抽屉
    "is-drawer": isDrawer.value,
    "is-drawer-open": isDrawer.value && mobileMenuOpen.value,
  };
});

const closeMobileMenu = () => {
  settingsStore.closeMobileMenu();
};

const handleIsMobile = () => {
  return document.body.getBoundingClientRect().width - 1 < 992;
};

const handleResize = () => {
  if (!document.hidden) {
    const isMobile = handleIsMobile();
    if (isMobile) {
      //横向布局时如果是手机端访问那么改成纵向版
      settingsStore.changeLayout("vertical");
    } else {
      settingsStore.changeLayout(oldLayout.value);
    }

    settingsStore.toggleDevice(isMobile ? "mobile" : "desktop");
  }
};

onBeforeMount(() => {
  window.addEventListener("resize", handleResize);
  
  // 页面加载时检查是否有保存的路由信息
  const savedRoute = sessionStorage.getItem('currentRoute');
  if (savedRoute) {
    try {
      const routeInfo = JSON.parse(savedRoute);
      // 这里可以添加恢复路由状态的逻辑，比如重新设置Vuex中的路由状态
      console.log('恢复保存的路由信息:', routeInfo);
      // 清除保存的路由信息
      sessionStorage.removeItem('currentRoute');
    } catch (e) {
      console.error('解析保存的路由信息失败:', e);
    }
  }
});

// 页面刷新前保存当前路由信息
const handleBeforeUnload = () => {
  // 保存当前路由到 sessionStorage
  sessionStorage.setItem('currentRoute', JSON.stringify({
    path: window.location.hash.replace('#', ''),
    fullPath: window.location.href
  }));
};

// 监听页面可见性变化，处理页面切换
const handleVisibilityChange = () => {
  if (document.hidden) {
    // 页面隐藏时保存路由信息
    handleBeforeUnload();
  }
};

onMounted(() => {
  window.addEventListener('beforeunload', handleBeforeUnload);
  document.addEventListener('visibilitychange', handleVisibilityChange);
});

onBeforeUnmount(() => {
  window.removeEventListener("resize", handleResize);
  window.removeEventListener('beforeunload', handleBeforeUnload);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  controller.value.abort();
  clearTimeout(timeOutID);
});

// 相当于mounted
oldLayout.value = layout.value;
const isMobile = handleIsMobile();
if (isMobile) {
  //横向布局时如果是手机端访问那么改成纵向版
  settingsStore.changeLayout("vertical");
} else {
  settingsStore.changeLayout(oldLayout.value);
}
settingsStore.toggleDevice(isMobile ? "mobile" : "desktop");
if (isMobile) {
  // ★ 手机端不再「2 秒后自动折叠侧边栏」——
  //   侧边栏现在是抽屉，默认就是收起的（mobileMenuOpen = false），
  //   再动 collapse 只会把电脑端的折叠状态一起改掉。
  settingsStore.closeMobileMenu();
} else {
  settingsStore.openSideBar();
}

nextTick(() => {
  window.addEventListener(
    "storage",
    (e) => {
      if (e.key === tokenName || e.key === null) window.location.reload();
      if (e.key === tokenName && e.value === null) window.location.reload();
    },
    {
      capture: false,
      signal: controller.value?.signal,
    }
  );
});
</script>

<style lang="scss" scoped>
@mixin fix-header {
  position: fixed;
  top: 0;
  right: 0;
  left: 0;
  z-index: $base-z-index - 2;
  width: 100%;
  overflow: hidden;
}

.erp-layout-wrapper {
  position: relative;
  width: 100%;
  height: 100%;

  .layout-container-horizontal {
    position: relative;

    &.fixed {
      padding-top: calc(#{$base-top-bar-height} + #{$base-tabs-bar-height});
    }

    &.fixed.no-tabs-bar {
      padding-top: $base-top-bar-height;
    }

    :deep() {
      .erp-main {
        width: 88%;
        margin: auto;
      }

      .fixed-header {
        @include fix-header;
      }

      /* ★ A2：横向布局的标签栏外层 —— 原来是纯白底 + 投影，
         在底板渐变上就是「贴了一条白胶带」。改成透明，
         让渐变从顶栏一路流到内容区。 */
      .tag-view-show {
        background: transparent;
        box-shadow: none;
      }

      .nav-container {
        .fold-unfold {
          display: none;
        }
      }

      .main-padding {
        .app-main-container {
          margin-top: $base-padding;
          margin-bottom: $base-padding;
          /* ★ A2：内容白面板改成透明 —— 白底会把底板渐变整块挡掉，
             顶部/底部看起来就是两条白横带。 */
          background: transparent;
        }
      }
    }
  }

  .layout-container-vertical {
    position: relative;

    .mask {
      position: fixed;
      top: 0;
      right: 0;
      bottom: 0;
      left: 0;
      z-index: $base-z-index - 1;
      width: 100%;
      height: 100vh;
      overflow: hidden;
      background: #000;
      opacity: 0.5;
    }

    &.fixed {
      padding-top: calc(#{$base-nav-bar-height} + #{$base-tabs-bar-height});
    }

    &.fixed.no-tabs-bar {
      padding-top: $base-nav-bar-height;
    }

    .erp-main {
      position: relative;
      min-height: 100%;
      margin-left: $base-left-menu-width;
      background: #f6f8f9;
      transition: $base-transition;

      :deep() {
        .fixed-header {
          @include fix-header;

          left: $base-left-menu-width;
          width: $base-right-content-width;
          /* ★ A2：顶部固定栏的下沿投影改成一道渐隐的柔影 ——
             实心投影会在渐变上切出一条横线。 */
          box-shadow: 0 8px 20px rgba(24, 34, 58, 0.06);
          transition: $base-transition;
        }

        .nav-container {
          position: relative;
          box-sizing: border-box;
        }

        .tabs-container {
          box-sizing: border-box;
        }

        .app-main-container {
          width: calc(100% - #{$base-padding} - #{$base-padding});
          margin: $base-padding auto;
          /* ★ A2：同上 —— 内容白面板透明化，渐变上下贯通。 */
          background: transparent;
          border-radius: $base-border-radius;
        }
      }

      &.is-collapse-main {
        margin-left: $base-left-menu-width-min;

        :deep() {
          .fixed-header {
            left: $base-left-menu-width-min;
            width: calc(100% - 65px);
          }
        }
      }
    }
  }

  /* 手机端开始 */
  &.mobile {
    :deep() {
      .el-pager,
      .el-pagination__jump {
        display: none;
      }

      .layout-container-vertical {
        .erp-main {
          width: 100%;
          margin-left: 0;
        }
      }

      .erp-main {
        .fixed-header {
          left: 0 !important;
          width: 100% !important;
        }
      }
    }
  }

  /* 手机端结束 */

  /*
   * ★ 手机适配：抽屉布局（≤1023px）
   *
   *   侧边栏不再是「固定占 240px 的一列」，而是收进顶栏汉堡按钮拉出的抽屉：
   *     - 抽屉打开 → .is-drawer-open（ErpSide 用 transform 滑进来）
   *     - 抽屉关闭 → 侧栏整体 translateX(-100%)，内容区占满整屏
   *   断点比原来的 .mobile（992）宽到 1023 —— 平板（768~1023）同样没有
   *   常驻侧栏，否则 768 宽的屏幕上侧栏就吃掉三分之一。
   */
  &.is-drawer {
    :deep() {
      .layout-container-vertical {
        .erp-main {
          width: 100%;
          margin-left: 0;
        }
      }

      .erp-main {
        .fixed-header {
          left: 0 !important;
          width: 100% !important;
        }
      }
    }

    .mask {
      z-index: $base-z-index - 1;
    }
  }

  /*
   * ★ 手机端（≤767）：固定头部的高度跟着压缩后的顶栏/标签栏走
   *
   *   顶栏 60 → 52、标签栏 55 → 44，
   *   固定头部占位必须同步（原来固定的是 60 + 55 = 115px），
   *   否则内容区顶部会空出一截。
   *
   *   ★ 注意占位是写在 **.layout-container-vertical** 上的（不是外层 wrapper），
   *     之前改错了地方 → 手机上内容区顶部一直多空 15px。
   */
  @media (max-width: 767px) {
    .layout-container-vertical {
      &.fixed {
        padding-top: 96px !important;
      }

      &.fixed.no-tabs-bar {
        padding-top: 52px !important;
      }
    }
  }
}
</style>
