<template>
  <!--
    ★ ERP 模板改造点：折叠态的子菜单弹层不再用 Element Plus 的 el-sub-menu popper，
      换成项目自研的公共玻璃浮层（GlassPopover + GlassMenuList）。

      为什么换：EP 弹层的内部结构（el-popper / el-scrollbar / inline style 变量）改不动，
      之前在那边连续踩过「容器类名冲突 / scoped 规则提升 / el-scrollbar 溢出 /
      inline style 变量」四个坑；而项目里已经自写了公共玻璃浮层，
      头像下拉（ErpAvatar）就是用它换掉 el-dropdown 的，材质与交互已经验证过。

      展开态**完全不动** el-sub-menu —— 树形菜单的展开/收起、active 注册、
      路由高亮逻辑很复杂，碰了容易坏。
  -->
  <div v-if="collapse" class="erp-collapse-sub">
    <GlassPopover
      ref="popoverRef"
      trigger="hover"
      placement="right-start"
      :width="200"
      :offset="6"
    >
      <template #trigger>
        <!--
          ★ 触发器上带 `el-sub-menu__title` 这个类名有两个用意：
            ① 折叠态的截图/自动化脚本按 `.el-sub-menu__title` 找悬停目标；
            ② 侧边栏样式表里那批 `.el-sub-menu__title` 规则
               （ErpSide/index.vue）用 :not(.erp-collapse-trigger) 排除了本元素，
               所以外观完全由下面自绘的 class 决定，不依赖 EP 的类名。
        -->
        <div
          class="erp-collapse-trigger el-sub-menu__title"
          :class="{ 'is-active': triggerActive }"
        >
          <el-icon v-if="item && item.meta && item.meta.icon" class="erp-fas-icon">
            <component :is="getIconComponent(item.meta.icon)" />
          </el-icon>
        </div>
      </template>

      <GlassMenuList :items="menuItems" @select="onSelect" />
    </GlassPopover>
  </div>

  <el-sub-menu
    v-else
    ref="subMenu"
    :index="handlePath(item.path)"
    :popper-append-to-body="false"
  >
    <template #title>
      <el-icon v-if="item.meta && item.meta.icon" class="erp-fas-icon">
        <component :is="getIconComponent(item.meta.icon)" />
      </el-icon>
      <span>{{ item.meta.title }}</span>
    </template>
    <slot />
  </el-sub-menu>
</template>

<script setup>
import { computed, ref } from "vue";
import { useRouter, useRoute } from "vue-router";
import { isExternal } from "@/utils/validate";
import path from "path";
import { faToElIcon } from "@/utils/icons";
// ★ Vuex → Pinia
import { useSettingsStore } from "@/stores/settings";
import GlassPopover from "@/components/GlassPopover.vue";
import GlassMenuList from "@/components/GlassMenuList.vue";

defineOptions({
  name: "ErpSubmenu",
});

const settingsStore = useSettingsStore();
const router = useRouter();
const route = useRoute();

const props = defineProps({
  routeChildren: {
    type: Object,
    default: () => null,
  },
  item: {
    type: Object,
    default: () => null,
  },
  fullPath: {
    type: String,
    default: "",
  },
});

/** 侧边栏是否折叠 —— 折叠态走自绘浮层，展开态走 EP 的 el-sub-menu */
const collapse = computed(() => settingsStore.collapse);

/** 浮层实例（选中菜单项后主动收起） */
const popoverRef = ref(null);

const handlePath = (routePath) => {
  if (isExternal(routePath)) {
    return routePath;
  }
  if (isExternal(props.fullPath)) {
    return props.fullPath;
  }
  return path.resolve(props.fullPath, routePath);
};

// 将路由中的icon名称转换为Element Plus图标组件
const getIconComponent = (iconName) => {
  // 直接使用导入的faToElIcon函数
  return faToElIcon(iconName);
};

/**
 * 折叠态浮层里的菜单项数据
 *
 * ★ 只取一级：折叠态弹层空间有限，孙级（子项自己的 children）不做二级浮层，
 *   这与 EP 折叠态的实际表现一致（有孙级的子项做成不可点的分组标题）。
 */
const menuItems = computed(() => {
  const children = (props.item && props.item.children) || [];
  return children
    .filter((child) => child && !child.hidden)
    .map((child) => {
      const full = handlePath(child.path);
      const hasChildren = !!(child.children && child.children.length);
      return {
        key: full,
        label: (child.meta && child.meta.title) || child.path,
        icon:
          child.meta && child.meta.icon
            ? getIconComponent(child.meta.icon)
            : undefined,
        // 当前路由命中该项 → 品牌色胶囊高亮
        active: route.path === full,
        // 有孙级 → 不可点的分组标题（避免点了跳到没有组件的中间层路由）
        disabled: hasChildren,
        // 跳转用（跳转逻辑与 ErpMenuItem 保持一致）
        path: child.path,
        target: child.meta && child.meta.target,
      };
    });
});

/** 触发器高亮：当前路由落在它的某个子项里 */
const triggerActive = computed(() =>
  menuItems.value.some((menuItem) => menuItem.active)
);

/** 点击菜单项 → 跳转 + 收起浮层（跳转逻辑照抄 ErpMenuItem 的 handleLink） */
const onSelect = (menuItem) => {
  // 先收起浮层（自己写的浮层不像 el-dropdown 那样自动收起）
  popoverRef.value?.close();
  if (!menuItem || menuItem.disabled) return;

  const routePath = menuItem.path;
  const target = menuItem.target;
  const full = menuItem.key;

  if (target === "_blank") {
    if (isExternal(routePath)) {
      window.open(routePath);
    } else if (isExternal(props.fullPath)) {
      window.open(props.fullPath);
    } else if (route.path !== full) {
      const routeData = router.resolve(full);
      window.open(routeData.href);
    }
  } else {
    if (isExternal(routePath)) {
      window.location.href = routePath;
    } else if (isExternal(props.fullPath)) {
      window.location.href = props.fullPath;
    } else if (route.path !== full) {
      router.push(full);
    }
  }
};
</script>

<style lang="scss" scoped>
/*
 * ★ 折叠态触发器 —— 自绘外观，不依赖 Element Plus 的类名。
 *   复刻展开态 .el-sub-menu__title 的观感：
 *     46px 高 / 圆角 14px / 图标居中 / hover 有浅色玻璃高光底。
 */

.erp-collapse-sub {
  width: 100%;
}

/*
 * ★ GlassPopover 的锚点默认是 inline-flex（宽度随内容收缩），
 *   折叠态需要它撑满侧边栏 —— 否则里面的触发器宽度（calc(100% - 12px)）
 *   没有确定的包含块宽度可用。
 */
.erp-collapse-sub :deep(.gp-anchor) {
  display: block;
  width: 100%;
}

.erp-collapse-trigger {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: calc(100% - 12px);
  height: 46px;
  line-height: 46px;
  margin: 2px 6px;
  padding: 0;
  border-radius: 14px;
  color: var(--erp-side-ink);
  cursor: pointer;
  user-select: none;
  transition: background-color 0.25s ease, color 0.25s ease,
    box-shadow 0.25s ease;

  .erp-fas-icon {
    margin-right: 0;
    font-size: 18px;
    color: var(--erp-side-ink-soft);
    transition: color 0.25s ease;
  }

  /* hover：极浅的玻璃高光 */
  &:hover {
    background-color: var(--erp-side-hover-bg);
    color: var(--erp-side-ink-strong);

    .erp-fas-icon {
      color: var(--erp-side-ink-strong);
    }
  }

  /* 当前页在它下面 → 品牌色胶囊（与一级菜单选中态一致） */
  &.is-active {
    background-color: var(--erp-side-active-bg);
    color: #ffffff;
    font-weight: 600;
    box-shadow: 0 6px 16px var(--erp-side-active-glow);

    .erp-fas-icon {
      color: #ffffff;
    }
  }
}
</style>
