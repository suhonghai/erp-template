<template>
  <el-form class="search-form" :inline="inline" @submit.prevent>
    <el-form-item v-for="field in fields" :key="field.prop" :label="field.label">
      <el-input
        v-if="!field.type || field.type === 'input'"
        :model-value="form[field.prop]"
        :placeholder="field.placeholder || `请输入${field.label}`"
        clearable
        @update:model-value="setValue(field.prop, $event)"
      />
      <el-select
        v-else-if="field.type === 'select'"
        :model-value="form[field.prop]"
        :placeholder="field.placeholder || `请选择${field.label}`"
        clearable
        filterable
        @update:model-value="setValue(field.prop, $event)"
      >
        <el-option
          v-for="option in normalizeOptions(field.options)"
          :key="option.value"
          :label="option.label"
          :value="option.value"
        />
      </el-select>
      <el-date-picker
        v-else-if="field.type === 'date'"
        :model-value="form[field.prop]"
        type="date"
        value-format="YYYY-MM-DD"
        :placeholder="field.placeholder || `请选择${field.label}`"
        clearable
        @update:model-value="setValue(field.prop, $event)"
      />
      <el-date-picker
        v-else-if="field.type === 'daterange'"
        :model-value="form[field.prop]"
        type="daterange"
        value-format="YYYY-MM-DD"
        range-separator="至"
        start-placeholder="开始日期"
        end-placeholder="结束日期"
        clearable
        @update:model-value="setValue(field.prop, $event)"
      />
      <dict-select
        v-else-if="field.type === 'dict'"
        :model-value="form[field.prop]"
        :dict-type="field.dictType"
        :placeholder="field.placeholder || `请选择${field.label}`"
        @update:model-value="setValue(field.prop, $event)"
      />
      <tree-select
        v-else-if="field.type === 'tree'"
        :model-value="form[field.prop]"
        :data="field.data || []"
        :placeholder="field.placeholder || `请选择${field.label}`"
        @update:model-value="setValue(field.prop, $event)"
      />
    </el-form-item>

    <el-form-item class="search-form__actions">
      <el-button type="primary" :loading="loading" @click="emit('search')">
        查询
      </el-button>
      <el-button @click="handleReset">重置</el-button>
    </el-form-item>
  </el-form>
</template>

<script setup lang="ts">
/**
 * ★ ERP 通用查询区组件
 *   纯表单组件，不自带取数逻辑 —— 查询条件由父页面通过 v-model 持有。
 *   fields: [{ prop, label, type, options, placeholder }]
 *   type 支持 input / select / date / daterange / dict / tree
 */
import { reactive, watch } from "vue";
import DictSelect from "./DictSelect.vue";
import TreeSelect from "./TreeSelect.vue";

defineOptions({
  name: "SearchForm",
});

const props = defineProps({
  /** 字段定义 */
  fields: {
    type: Array,
    default: () => [],
  },
  /** 查询条件（v-model） */
  modelValue: {
    type: Object,
    default: () => ({}),
  },
  /** 是否行内表单 */
  inline: {
    type: Boolean,
    default: true,
  },
  /** 查询按钮 loading */
  loading: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(["update:modelValue", "search", "reset"]);

const form = reactive<any>({});

/** 把外部查询条件同步进本地表单 */
const syncFromProps = (value: any) => {
  Object.keys(form).forEach((key: any) => delete form[key]);
  Object.assign(form, value || {});
};

watch(() => props.modelValue, syncFromProps, { immediate: true, deep: true });

/** 统一兼容 [{label,value}] 与 ['a','b'] 两种 options 写法 */
const normalizeOptions = (options: any) => {
  if (!Array.isArray(options)) return [];
  return options.map((option: any) =>
    option !== null && typeof option === "object"
      ? option
      : { label: String(option), value: option }
  );
};

const setValue = (prop: any, value: any) => {
  form[prop] = value;
  emit("update:modelValue", { ...form });
};

const handleReset = () => {
  Object.keys(form).forEach((key: any) => delete form[key]);
  emit("update:modelValue", {});
  emit("reset");
};
</script>

<style lang="scss" scoped>
.search-form {
  .el-form-item {
    margin-bottom: 0;
  }

  &__actions {
    margin-left: 8px;
  }
}
</style>
