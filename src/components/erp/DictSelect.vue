<template>
  <el-select
    :model-value="innerValue"
    :placeholder="placeholder"
    :disabled="disabled"
    :clearable="clearable"
    :multiple="multiple"
    :loading="loading"
    filterable
    @update:model-value="handleChange"
  >
    <el-option
      v-for="item in options"
      :key="item.value"
      :label="item.label"
      :value="item.value"
    />
  </el-select>
</template>

<script setup lang="ts">
/**
 * ★ ERP 字典下拉组件
 *   数据来源固定为后端字典项接口：GET /api/v1/admin/dict-items/by-type/{dictType}
 *   （不分页，接口本身就是给下拉框用的）。
 */
import { computed, ref, watch } from "vue";
import { getDictItemsByType } from "@/api/system";

defineOptions({
  name: "DictSelect",
});

const props = defineProps({
  /** 字典类型，如 sys_normal_disable */
  dictType: {
    type: String,
    default: "",
  },
  /** 选中值（v-model） */
  value: {
    type: [String, Number, Array],
    default: "",
  },
  /** 选中值（v-model 的另一种写法，二选一即可） */
  modelValue: {
    type: [String, Number, Array],
    default: undefined,
  },
  placeholder: {
    type: String,
    default: "请选择",
  },
  disabled: {
    type: Boolean,
    default: false,
  },
  clearable: {
    type: Boolean,
    default: true,
  },
  multiple: {
    type: Boolean,
    default: false,
  },
  /** 只取启用状态（status === '1'）的字典项 */
  activeOnly: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(["update:value", "update:modelValue", "change"]);

const innerValue = computed(() =>
  props.modelValue !== undefined ? props.modelValue : props.value
);

const loading = ref<boolean>(false);
const items = ref<any[]>([]);

const options = computed(() =>
  items.value.map((item: any) => ({
    label: item.dictLabel,
    value: item.dictValue,
  }))
);

const load = async () => {
  if (!props.dictType) {
    items.value = [];
    return;
  }
  loading.value = true;
  try {
    const res = await getDictItemsByType(props.dictType);
    const list = Array.isArray(res && res.data) ? res.data : [];
    items.value = list
      .filter((item: any) => !props.activeOnly || String(item.status) === "1")
      .slice()
      .sort((a: any, b: any) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));
  } catch (error) {
    items.value = [];
  } finally {
    loading.value = false;
  }
};

watch(() => props.dictType, load, { immediate: true });

const handleChange = (val: any) => {
  emit("update:value", val);
  emit("update:modelValue", val);
  emit("change", val);
};
</script>
