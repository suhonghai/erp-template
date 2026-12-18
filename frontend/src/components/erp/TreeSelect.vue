<template>
  <!--
    ★ popper-class="erp-popover" —— 树的展开面板跟下拉框共用同一套玻璃材质
      （见 src/styles/erp-popover.scss）。
      el-tree-select 继承 el-select，支持 popper-class 这个 prop。
  -->
  <el-tree-select
    class="tree-select"
    :model-value="innerValue"
    :data="data"
    :props="treeProps"
    :node-key="nodeKey"
    :check-strictly="checkStrictly"
    :placeholder="placeholder"
    :disabled="disabled"
    :clearable="clearable"
    :multiple="multiple"
    filterable
    popper-class="erp-popover"
    style="width: 100%"
    @update:model-value="handleChange"
  />
</template>

<script setup lang="ts">
/**
 * ★ ERP 树选择组件（基于 el-tree-select）
 *   数据由父组件传入（一般是后端 /admin/depts/tree 这类接口的返回）。
 */
import { computed, type PropType } from "vue";
import type { TreeNodeData } from "element-plus";

defineOptions({
  name: "TreeSelect",
});

const props = defineProps({
  /** 树数据 */
  data: {
    type: Array as PropType<TreeNodeData[]>,
    default: () => [],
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
  /** 是否父子不关联 */
  checkStrictly: {
    type: Boolean,
    default: true,
  },
  /** 节点 label 字段名 */
  labelKey: {
    type: String,
    default: "deptName",
  },
  /** 子节点字段名 */
  childrenKey: {
    type: String,
    default: "children",
  },
  /**
   * ★ 节点主键字段名（对应 el-tree-select 的 node-key）。
   *   后端树接口的主键不一定叫 id（部门树常是 deptId）——
   *   写死 "id" 的话 el-tree-select 找不到节点，**选中项回显和高亮会失效**
   *   （modelValue 传得再对也没用）。
   */
  nodeKey: {
    type: String,
    default: "id",
  },
});

const emit = defineEmits(["update:value", "update:modelValue", "change"]);

const innerValue = computed(() =>
  props.modelValue !== undefined ? props.modelValue : props.value
);

const treeProps = computed(() => ({
  label: props.labelKey,
  children: props.childrenKey,
}));

const handleChange = (val: any) => {
  emit("update:value", val);
  emit("update:modelValue", val);
  emit("change", val);
};
</script>

<style lang="scss" scoped>
/*
 * ★ 树选择整体淡入。
 *   树的下拉面板展开/收起用 Element Plus 自带的 transition，
 *   这里只补「控件本身出现」这一次反馈 —— 不做弹跳、不做缩放。
 */
.tree-select {
  animation: motion-fade-in var(--motion-duration-base) var(--motion-ease-out) backwards;
}
</style>
