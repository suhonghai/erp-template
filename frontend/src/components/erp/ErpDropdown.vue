<template>
  <el-dropdown
    v-bind="$attrs"
    :trigger="trigger"
    :placement="placement"
    :hide-on-click="hideOnClick"
    :popper-class="mergedPopperClass"
    @command="handleCommand"
    @visible-change="handleVisibleChange"
  >
    <!-- 触发器 -->
    <slot />

    <!--
      ★ 两种用法，二选一：
        1. 给了 dropdown 插槽 → 完全自定义菜单内容（要分组、要自定义结构时用）
        2. 没给 dropdown 插槽 → 走 options prop（最常见）
    -->
    <template #dropdown>
      <slot v-if="$slots.dropdown" name="dropdown" />
      <el-dropdown-menu v-else>
        <template v-for="(option, index) in options" :key="option.value ?? index">
          <li
            v-if="option.divider"
            class="erp-dropdown__divider"
            role="separator"
          />
          <el-dropdown-item
            v-else
            :command="option.command ?? option.value"
            :disabled="option.disabled"
            :class="{ 'is-danger': option.danger }"
          >
            <el-icon v-if="option.icon" class="erp-dropdown__icon">
              <component :is="option.icon" />
            </el-icon>
            <span>{{ option.label }}</span>
          </el-dropdown-item>
        </template>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<script setup lang="ts">
/**
 * ★ ERP 公共下拉菜单（基于 Element Plus 的 el-dropdown）
 *
 *   为什么要有这个组件：
 *     同 ErpSelect —— Element 原生 el-dropdown 没有玻璃材质，
 *     以前的玻璃感是 styles/aurora.scss 里一段
 *     `html body .el-dropdown-menu` 全局覆写撑起来的。
 *     那种做法谁都可能写出「长得不像」的下拉菜单，
 *     换主题时也只有走全局选择器的那几处会跟着变。
 *     现在把「视觉 + popper-class」一起收进组件：
 *       · 样式只挂在组件自动加上的 .erp-popover 下（见 styles/erp-popover.scss）；
 *       · 所有颜色走 CSS 变量 → 换主题自动跟随，主色不写死在 JS 里。
 *
 *   用法：
 *     <erp-dropdown @command="onCommand">
 *       <el-button>更多</el-button>
 *     </erp-dropdown>
 *     <erp-dropdown :options="items" @command="onCommand">…</erp-dropdown>
 */
import { computed, type PropType } from "vue";
import type { ErpDropdownOption } from "./types";

defineOptions({
  name: "ErpDropdown",
  // ★ 透传：class / style / 原生事件等交给内部的 el-dropdown。
  inheritAttrs: false,
});

const props = defineProps({
  /** 菜单项（没给 dropdown 插槽时生效） */
  options: {
    type: Array as PropType<ErpDropdownOption[]>,
    default: () => [],
  },
  /** 触发方式 */
  trigger: {
    type: String as PropType<"hover" | "click" | "contextmenu">,
    default: "hover",
  },
  /** 浮层位置 */
  placement: {
    type: String as PropType<
      "top" | "top-start" | "top-end" | "bottom" | "bottom-start" | "bottom-end"
    >,
    default: "bottom-start",
  },
  /** 点击菜单项后是否关闭浮层 */
  hideOnClick: {
    type: Boolean,
    default: true,
  },
  /** 额外的浮层类名（自动跟默认的 .erp-popover 合并） */
  popperClass: {
    type: String,
    default: "",
  },
});

const emit = defineEmits({
  /**
   * 命令值原样透传（来自 options 里的 command / value）。
   * ★ 类型用 any：跟 Element Plus 原生 el-dropdown 的 command 事件保持一致 ——
   *   业务侧的写法通常是 `(command: string) => handle(command)`，
   *   这里收窄成 string|number 会让那些写法全部报类型错。
   */
  command: (command: any) => true,
  "visible-change": (visible: boolean) => true,
});

/**
 * ★ 浮层类名：默认挂上 .erp-popover（样式来源 styles/erp-popover.scss），
 *   业务自己传的类名追加在后面，不覆盖默认的。
 */
const mergedPopperClass = computed(() => {
  const custom = props.popperClass.trim();
  return custom ? `erp-popover ${custom}` : "erp-popover";
});

const handleCommand = (command: string | number | undefined) => {
  emit("command", command);
};

const handleVisibleChange = (visible: boolean) => {
  emit("visible-change", visible);
};
</script>

<style lang="scss" scoped>
/*
 * ★ 菜单项里的图标排版。
 *   浮层是 teleport 到 body 的，scoped 的属性选择器命中不到面板内部，
 *   所以靠类名定位（样式写在组件里，但只影响这个组件渲染出来的菜单）。
 */
.erp-dropdown__icon {
  margin-right: 6px;
  vertical-align: -2px;
}
</style>
