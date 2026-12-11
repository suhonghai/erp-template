<template>
  <div class="top-container erp-glass erp-glass--dark">
    <div class="erp-main">
      <el-row :gutter="15">
        <el-col :lg="6" :md="6" :sm="6" :xl="6" :xs="6">
          <erp-logo />
        </el-col>
        <el-col :lg="12" :md="12" :sm="12" :xl="12" :xs="12">
          <el-menu
            active-text-color=" hsla(0, 0%, 100%, 0.95)"
            background-color="transparent"
            :collapse="collapse"
            :collapse-transition="false"
            :default-active="activeMenu"
            :default-openeds="defaultOpens"
            text-color=" hsla(0, 0%, 100%, 0.95)"
            menu-trigger="hover"
            mode="horizontal"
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
   *   本地 scoped 规则的优先级高于全局 .erp-glass--dark，
   *   任何 background 声明（包括 transparent 简写）都会把玻璃底色顶掉，
   *   面板就变成完全透明 → 文字压在浅色背景上，看不清。 */
  width: 100%;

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
              background-color: $base-color-blue !important;
              border-bottom: 0 solid transparent !important;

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
              border-bottom: 3px solid $base-color-blue !important;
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
      .username,
      .user-role {
        color: rgba($base-color-white, 0.9);
      }

      .username + i {
        color: rgba($base-color-white, 0.9);
      }

      svg {
        width: 1em;
        height: 1em;
        margin-right: 15px;
        font-size: $base-font-size-big;
        color: rgba($base-color-white, 0.9);
        cursor: pointer;
        fill: rgba($base-color-white, 0.9);
      }

      button {
        svg {
          margin-right: 0;
          color: rgba($base-color-white, 0.9);
          cursor: pointer;
          fill: rgba($base-color-white, 0.9);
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
 *   现象：浮层里是「灰白底 + 白字」（几乎看不见），下面还留一大块空白。
 *
 *   根因（实测）：
 *     · 浮层的 <ul class="el-menu el-menu--popup"> 上带着 **inline style**：
 *         --el-menu-text-color: hsla(0,0%,100%,0.95);  ← 白字
 *         --el-menu-bg-color: transparent;
 *       白字是从顶栏深色玻璃继承下来的，配上 Element 默认的浅色 popper
 *       就成了「白字压浅底」。
 *     · 浮层容器 .el-menu--popup-container 上还挂着 .el-menu--horizontal，
 *       于是它继承了一整套横向菜单的行高/高度 → 浮层过高、下方一片空白。
 *
 *   做法：给浮层单独一套「浅底 + 墨字 + 紧凑行高」。
 *   ★ 自定义属性是 inline style 写死的，普通规则压不住 ——
 *     必须带 !important（CSS 自定义属性支持 !important）。
 * ============================================================
 */
/* 外层容器只做「透明通道」。
 * ★ 这个 div 上同时挂着 .el-menu--horizontal —— Element 给这个类配了
 *   background-color: var(--el-menu-bg-color) + border-bottom，
 *   只写 .el-menu--popup-container（0,1,0）压不住同特异性的那条，
 *   结果容器自己透出一块灰板垫在浮层下面（白卡套灰板）。
 *   所以这里用双类选择器（0,2,0）把它彻底按死。 */
:global(.el-menu--horizontal.el-menu--popup-container) {
  height: auto !important;
  padding: 0 !important;
  border: 0 !important;
  border-radius: 0 !important;
  background: transparent !important;
  box-shadow: none !important;
}

/* 玻璃材质压在真正承载内容的 ul 上：贴合内容，不会多出一圈 */
:global(.el-menu--popup) {
  --el-menu-text-color: #232a3d !important;
  --el-menu-hover-text-color: #141a29 !important;
  --el-menu-active-color: #ffffff !important;
  --el-menu-bg-color: transparent !important;
  --el-menu-hover-bg-color: rgba(var(--el-color-primary-rgb), 0.1) !important;

  min-width: 184px !important;
  padding: 8px !important;
  border: 1px solid var(--erp-glass-card-border) !important;
  border-radius: 16px !important;
  background-color: var(--erp-glass-card-bg) !important;
  box-shadow: var(--erp-glass-card-shadow),
    inset 0 1px 0 var(--erp-glass-card-edge) !important;
  backdrop-filter: blur(var(--erp-glass-card-blur)) saturate(180%);
  -webkit-backdrop-filter: blur(var(--erp-glass-card-blur)) saturate(180%);
}

:global(.el-menu--popup .el-menu-item),
:global(.el-menu--popup .el-sub-menu__title) {
  height: 38px !important;
  line-height: 38px !important;
  margin: 2px 0 !important;
  padding: 0 12px !important;
  border-radius: 10px !important;
  color: #232a3d !important;
  font-weight: 500;
}

/* 图标跟随文字色，别留一圈灰。
 * ★ 必须写成独立的 :global 规则 —— 放进上面那个逗号分隔的 :global() 块里嵌套，
 *   Vue 的 scoped 编译器会把子选择器错误地提升到外层，
 *   结果变成「菜单项自身 color: inherit」，把深墨色覆盖掉。 */
:global(.el-menu--popup .el-menu-item .el-icon),
:global(.el-menu--popup .el-sub-menu__title .el-icon) {
  color: inherit !important;
}

:global(.el-menu--popup .el-menu-item:hover),
:global(.el-menu--popup .el-sub-menu__title:hover) {
  background-color: rgba(var(--el-color-primary-rgb), 0.1) !important;
  color: #141a29 !important;
}

:global(.el-menu--popup .el-menu-item.is-active) {
  background-color: var(--erp-side-active-bg) !important;
  color: #ffffff !important;
  font-weight: 600;
  box-shadow: 0 6px 16px var(--erp-side-active-glow) !important;
}
</style>
