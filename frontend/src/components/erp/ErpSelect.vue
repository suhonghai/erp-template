<template>
  <el-select
    v-bind="$attrs"
    :model-value="modelValue"
    :placeholder="placeholder"
    :clearable="clearable"
    :multiple="multiple"
    :filterable="filterable"
    :disabled="disabled"
    :size="size"
    :teleported="teleported"
    :popper-class="mergedPopperClass"
    :style="rootStyle"
    @update:model-value="handleUpdate"
    @change="handleChange"
    @visible-change="handleVisibleChange"
    @clear="handleClear"
  >
    <!--
      ★ 两种用法，二选一：
        1. 给了 default 插槽 → 自己写 <el-option>（选项复杂、要分组时用这个）
        2. 没给 default 插槽 → 走 options prop（最常见）
      注意：不能写成 v-for + v-else 在同一个元素上（v-if 的优先级高于 v-for），
      所以用 <template> 包一层。
    -->
    <template v-if="$slots.default">
      <slot />
    </template>
    <template v-else>
      <el-option
        v-for="option in options"
        :key="String(option.value)"
        :label="option.label"
        :value="option.value"
        :disabled="option.disabled"
      >
        <template v-if="option.icon" #default>
          <el-icon class="erp-select__icon">
            <component :is="option.icon" />
          </el-icon>
          <span class="erp-select__label">{{ option.label }}</span>
        </template>
      </el-option>
    </template>

    <template v-if="$slots.prefix" #prefix>
      <slot name="prefix" />
    </template>
    <template v-if="$slots.empty" #empty>
      <slot name="empty" />
    </template>
    <template v-if="$slots.tag" #tag>
      <slot name="tag" />
    </template>
  </el-select>
</template>

<script setup lang="ts">
/**
 * ★ ERP 公共下拉框（基于 Element Plus 的 el-select）
 *
 *   为什么要有这个组件：
 *     Element 原生 el-select 本身没有玻璃材质 —— 以前的玻璃感是
 *     styles/aurora.scss 里一段 `html body .el-select-dropdown` 全局覆写撑起来的。
 *     那种做法有两个问题：
 *       1. 谁新写一个 el-select，样式跟不跟得上全靠「他知不知道有这段覆写」；
 *       2. 换主题时只有走全局选择器的那几处会跟着变。
 *     现在把「视觉 + popper-class」一起收进组件：
 *       · 样式只挂在组件自动加上的 .erp-popover 下（见 styles/erp-popover.scss）；
 *       · 所有颜色走 CSS 变量 → 换主题自动跟随，主色不写死在 JS 里。
 *
 *   用法：
 *     <erp-select v-model="form.role" :options="roleOptions" placeholder="请选择角色" />
 *     <erp-select v-model="form.role"><el-option label="A" value="a" /></erp-select>
 */
import { computed, type PropType } from "vue";
import type { ErpSelectOption } from "./types";

defineOptions({
  name: "ErpSelect",
  // ★ 透传：class / style / 原生事件等交给内部的 el-select，
  //   由 v-bind="$attrs" 一次性带过去（自己声明的 props 不在其中）。
  inheritAttrs: false,
});

const props = defineProps({
  /** 选中值（v-model） */
  modelValue: {
    type: [String, Number, Boolean, Array, Object] as PropType<
      string | number | boolean | unknown[] | Record<string, unknown> | undefined
    >,
    default: undefined,
  },
  /** 选项列表（没给 default 插槽时生效） */
  options: {
    type: Array as PropType<ErpSelectOption[]>,
    default: () => [],
  },
  /** 占位文本 */
  placeholder: {
    type: String,
    default: "请选择",
  },
  /** 可清空 */
  clearable: {
    type: Boolean,
    default: true,
  },
  /** 多选 */
  multiple: {
    type: Boolean,
    default: false,
  },
  /** 可搜索 */
  filterable: {
    type: Boolean,
    default: false,
  },
  /** 禁用 */
  disabled: {
    type: Boolean,
    default: false,
  },
  /** 尺寸 */
  size: {
    type: String as PropType<"large" | "default" | "small" | "">,
    default: "",
  },
  /** 宽度（数字按 px 处理；字符串原样，如 "100%" / "12rem"） */
  width: {
    type: [String, Number],
    default: "",
  },
  /** 浮层是否挂到 body（挂到 body 才能脱离 overflow 裁剪，默认 true） */
  teleported: {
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
  "update:modelValue": (value: unknown) => true,
  change: (value: unknown) => true,
  "visible-change": (visible: boolean) => true,
  clear: () => true,
});

/**
 * ★ 浮层类名：默认挂上 .erp-popover（样式来源 styles/erp-popover.scss），
 *   业务自己传的类名追加在后面，不覆盖默认的。
 */
const mergedPopperClass = computed(() => {
  const custom = props.popperClass.trim();
  return custom ? `erp-popover ${custom}` : "erp-popover";
});

/** width 换算成根节点的内联宽度（数字 → px） */
const rootStyle = computed(() => {
  if (!props.width) return undefined;
  return {
    width: typeof props.width === "number" ? `${props.width}px` : props.width,
  };
});

const handleUpdate = (value: unknown) => {
  emit("update:modelValue", value);
};

const handleChange = (value: unknown) => {
  emit("change", value);
};

const handleVisibleChange = (visible: boolean) => {
  emit("visible-change", visible);
};

const handleClear = () => {
  emit("clear");
};
</script>

<style lang="scss" scoped>
/*
 * ★ 选项里的图标 + 文字排版。
 *   这里的图标在**下拉面板里**（teleport 到 body），scoped 的属性选择器
 *   不会命中它 —— 所以图标那一格靠 .erp-select__icon 的类名定位，
 *   样式写在组件里但只影响这个组件渲染出来的选项。
 */
.erp-select__icon {
  margin-right: 6px;
  vertical-align: -2px;
}

.erp-select__label {
  vertical-align: middle;
}
</style>
