<template>
  <div class="crud-table">
    <el-table
      v-loading="loading"
      :data="data"
      :row-key="rowKey"
      :default-expand-all="defaultExpandAll"
      :tree-props="treeProps"
      border
      stripe
      style="width: 100%"
      @selection-change="handleSelectionChange"
    >
      <el-table-column
        v-if="selection"
        type="selection"
        width="48"
        align="center"
      />
      <el-table-column
        v-for="column in columns"
        :key="column.prop"
        v-bind="columnAttrs(column)"
      >
        <template #default="scope">
          <slot
            :name="column.slot || `col-${column.prop}`"
            :row="scope.row"
            :column="column"
            :value="scope.row[column.prop]"
            :index="scope.$index"
          >
            <el-tag
              v-if="column.render === 'status'"
              :type="statusType(column, scope.row[column.prop])"
              :effect="tagEffect"
            >
              {{ statusText(column, scope.row[column.prop]) }}
            </el-tag>
            <span v-else-if="column.render === 'index'">
              {{ scope.$index + 1 }}
            </span>
            <span v-else>{{ cellText(column, scope.row) }}</span>
          </slot>
        </template>
      </el-table-column>

      <el-table-column
        v-if="showEdit || showDelete"
        label="操作"
        :width="actionWidth"
        align="center"
        fixed="right"
      >
        <template #default="scope">
          <slot name="action" :row="scope.row" :index="scope.$index">
            <el-button
              v-if="showEdit && canEdit"
              type="primary"
              link
              @click="emit('row-edit', scope.row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="showDelete && canDelete"
              type="danger"
              link
              @click="emit('row-delete', scope.row)"
            >
              删除
            </el-button>
          </slot>
        </template>
      </el-table-column>

      <template #empty>
        <el-empty :description="emptyText" :image-size="90" />
      </template>
    </el-table>

    <div v-if="showPagination" class="crud-table__footer">
      <el-pagination
        v-model:current-page="innerPage"
        v-model:page-size="innerSize"
        :page-sizes="pageSizes"
        :total="total"
        layout="total, sizes, prev, pager, next, jumper"
        background
        @current-change="handlePageChange"
        @size-change="handleSizeChange"
      />
      <el-button text :icon="Refresh" @click="emit('refresh')">刷新</el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * ★ ERP 通用表格组件
 *   纯展示组件，不自带任何取数逻辑 —— 数据由父页面通过 props 传入。
 *   列内容可用具名插槽覆盖：`<template #col-xxx="{ row, value }">`
 */
import { computed, type PropType } from "vue";
import { Refresh } from "@element-plus/icons-vue";
import { useUserStore } from "@/stores/user";
import type { CrudColumn, TagType } from "./types";

defineOptions({
  name: "CrudTable",
});

const props = defineProps({
  /** 列定义 [{ prop, label, width, minWidth, align, fixed, sortable, render, slot, options, formatter }] */
  columns: {
    type: Array as PropType<CrudColumn[]>,
    default: () => [],
  },
  /** 表格数据 */
  data: {
    type: Array as PropType<Record<string, any>[]>,
    default: () => [],
  },
  /** 总条数 */
  total: {
    type: Number,
    default: 0,
  },
  /** 加载中 */
  loading: {
    type: Boolean,
    default: false,
  },
  /** 当前页（v-model:page） */
  page: {
    type: Number,
    default: 1,
  },
  /** 每页条数（v-model:size） */
  size: {
    type: Number,
    default: 10,
  },
  /** 行 key 字段 */
  rowKey: {
    type: String,
    default: "id",
  },
  /** 是否显示多选列 */
  selection: {
    type: Boolean,
    default: false,
  },
  /** 是否显示内置「编辑」按钮 */
  showEdit: {
    type: Boolean,
    default: false,
  },
  /** 是否显示内置「删除」按钮 */
  showDelete: {
    type: Boolean,
    default: false,
  },
  /**
   * 内置「编辑」按钮所需权限码，如 system:user:update。
   * 留空表示不做按钮级权限控制（页面级权限已由路由兜住）。
   */
  editPermission: {
    type: String,
    default: "",
  },
  /** 内置「删除」按钮所需权限码，如 system:user:delete */
  deletePermission: {
    type: String,
    default: "",
  },
  /** 操作列宽度 */
  actionWidth: {
    type: [Number, String],
    default: 160,
  },
  /** 是否显示分页 */
  showPagination: {
    type: Boolean,
    default: true,
  },
  /** 树形表格是否默认展开全部 */
  defaultExpandAll: {
    type: Boolean,
    default: false,
  },
  /** 树形表格的子节点字段名 */
  treeProps: {
    type: Object,
    default: () => ({ children: "children" }),
  },
  /** 每页条数候选 */
  pageSizes: {
    type: Array as PropType<number[]>,
    default: () => [10, 20, 50, 100],
  },
  /** 空态文案 */
  emptyText: {
    type: String,
    default: "暂无数据",
  },
  /** 状态标签的视觉效果 */
  tagEffect: {
    type: String as PropType<"dark" | "light" | "plain">,
    default: "light",
  },
});

const emit = defineEmits([
  "update:page",
  "update:size",
  "query",
  "refresh",
  "row-edit",
  "row-delete",
  "selection-change",
]);

const userStore = useUserStore();

/**
 * 内置操作按钮的权限判断。
 * 没配权限码时一律显示（页面级权限已经由路由守卫兜住）；
 * 配了权限码但用户没有 → 按钮不渲染。
 */
const canEdit = computed(
  () => !props.editPermission || userStore.hasPermission(props.editPermission)
);
const canDelete = computed(
  () => !props.deletePermission || userStore.hasPermission(props.deletePermission)
);

const innerPage = computed({
  get: () => props.page,
  set: (value: any) => emit("update:page", value),
});

const innerSize = computed({
  get: () => props.size,
  set: (value: any) => emit("update:size", value),
});

/** 把列定义里自定义的字段剔除，剩下的直接透传给 el-table-column */
const columnAttrs = (column: CrudColumn) => {
  const {
    prop,
    label,
    render,
    slot,
    formatter,
    options,
    ...rest
  } = column || ({} as CrudColumn);
  return { prop, label, ...rest };
};

/** 普通单元格文本 */
const cellText = (column: CrudColumn, row: Record<string, any>) => {
  const value = row[column.prop];
  if (typeof column.formatter === "function") {
    return column.formatter(row, value, column);
  }
  if (value === undefined || value === null) return "";
  return String(value);
};

/** 状态标签文案：options 里找 value 相同的项 */
const statusText = (column: CrudColumn, value: any) => {
  const options = column.options || [];
  const hit = options.find((item) => String(item.value) === String(value));
  return hit ? hit.label : value === undefined || value === null ? "" : String(value);
};

/** 状态标签颜色 */
const statusType = (column: CrudColumn, value: any): TagType => {
  const options = column.options || [];
  const hit = options.find((item) => String(item.value) === String(value));
  return hit && hit.type ? hit.type : "info";
};

/**
 * 分页变化时触发查询。
 * 改每页条数时 el-pagination 可能连续抛 size-change / current-change 两个事件，
 * 这里用同一个 tick 的标记把它们合并成一次查询，避免重复请求。
 */
let queryPending = false;
const triggerQuery = () => {
  if (queryPending) return;
  queryPending = true;
  emit("query");
  setTimeout(() => {
    queryPending = false;
  }, 0);
};

const handlePageChange = () => triggerQuery();

const handleSizeChange = () => triggerQuery();

const handleSelectionChange = (rows: any) => emit("selection-change", rows);
</script>

<style lang="scss" scoped>
.crud-table__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 16px;
}
</style>
