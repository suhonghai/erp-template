<template>
  <el-scrollbar
    :class="{ 'is-collapse': collapse }"
    class="side-container erp-glass erp-glass--dark"
  >
    <erp-logo />
    <el-menu
      active-text-color=" hsla(0, 0%, 100%, 0.95)"
      background-color="transparent"
      :collapse="collapse"
      :collapse-transition="false"
      :default-active="activeMenu"
      :default-openeds="defaultOpens"
      text-color=" hsla(0, 0%, 100%, 0.95)"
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
import { computed } from "vue";
import { useRoute } from "vue-router";
import { defaultOopeneds } from "@/config";
// ★ ERP 模板改造点：Vuex → Pinia
import { useSettingsStore } from "@/stores/settings";
import { useRoutesStore } from "@/stores/routes";

defineOptions({
  name: "ErpSide",
});

const settingsStore = useSettingsStore();
const routesStore = useRoutesStore();
const route = useRoute();

const collapse = computed(() => settingsStore.collapse);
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
</script>

<style lang="scss" scoped>
@mixin active {
  &:hover {
    color: $base-color-white;
    background-color: $base-menu-background-active !important;
  }

  &.is-active {
    color: $base-color-white;
    background-color: $base-menu-background-active !important;
  }
}

.side-container {
  position: fixed;
  top: 0;
  bottom: 0;
  left: 0;
  z-index: $base-z-index;
  width: $base-left-menu-width;
  height: 100vh;
  overflow: hidden;
  /* ★ 侧边栏改成液态玻璃：**不要在这里写 background** ——
   *   scoped 规则优先级高于全局 .erp-glass--dark，写了就把玻璃底色顶没了。 */
  box-shadow: 2px 0 6px rgba(0, 21, 41, 0.35);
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
    }
  }

  :deep() {
    .el-scrollbar__wrap {
      overflow-x: hidden;
    }

    .el-menu {
      border: 0;
    }

    .el-menu-item,
    .el-submenu__title {
      height: $base-menu-item-height;
      line-height: $base-menu-item-height;
    }

    .el-menu-item {
      @include active;
    }
  }
}
</style>
