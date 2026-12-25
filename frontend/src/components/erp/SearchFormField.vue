<template>
  <el-input
    v-if="!field.type || field.type === 'input'"
    :model-value="modelValue"
    :placeholder="field.placeholder || `请输入${field.label}`"
    clearable
    @update:model-value="emit('update:modelValue', $event)"
  />
  <erp-select
    v-else-if="field.type === 'select'"
    :model-value="modelValue"
    :placeholder="field.placeholder || `请选择${field.label}`"
    popper-class="search-form-popover-popper"
    clearable
    :filterable="!isPhone"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-option
      v-for="option in normalizedOptions"
      :key="option.value"
      :label="option.label"
      :value="option.value"
    />
  </erp-select>
  <el-date-picker
    v-else-if="field.type === 'date'"
    :model-value="modelValue"
    type="date"
    value-format="YYYY-MM-DD"
    popper-class="search-form-popover-popper"
    :placeholder="field.placeholder || `请选择${field.label}`"
    clearable
    @update:model-value="emit('update:modelValue', $event)"
  />
  <el-date-picker
    v-else-if="field.type === 'daterange'"
    :model-value="modelValue"
    type="daterange"
    value-format="YYYY-MM-DD"
    popper-class="search-form-popover-popper"
    range-separator="至"
    start-placeholder="开始日期"
    end-placeholder="结束日期"
    clearable
    @update:model-value="emit('update:modelValue', $event)"
  />
  <tree-select
    v-else-if="field.type === 'tree'"
    :model-value="modelValue"
    popper-class="search-form-popover-popper"
    :data="field.data || []"
    :placeholder="field.placeholder || `请选择${field.label}`"
    @update:model-value="emit('update:modelValue', $event)"
  />
</template>

<script setup lang="ts">
/**
 * ★ 查询字段控件（SearchForm 内部复用）
 *   把 input / select / date / daterange / tree 五种控件的渲染集中到一处，
 *   让「桌面行内表单 / 手机筛选面板 / 折叠后的浮层」共用同一份实现。
 */
import { computed, type PropType } from "vue";
import TreeSelect from "./TreeSelect.vue";
import ErpSelect from "./ErpSelect.vue";
import { useViewport } from "./useViewport";
import type { SearchField, SearchFieldOption } from "./types";

defineOptions({
  name: "SearchFormField",
});

const props = defineProps({
  field: {
    type: Object as PropType<SearchField>,
    required: true,
  },
  modelValue: {
    type: null as unknown as PropType<any>,
    default: undefined,
  },
});

const emit = defineEmits(["update:modelValue"]);

const { isPhone } = useViewport();

/** 统一兼容 [{label,value}] 与 ['a','b'] 两种 options 写法 */
const normalizedOptions = computed<SearchFieldOption[]>(() => {
  const options = props.field.options;
  if (!Array.isArray(options)) return [];
  return options.map((option) =>
    option !== null && typeof option === "object"
      ? option
      : { label: String(option), value: option }
  );
});
</script>
