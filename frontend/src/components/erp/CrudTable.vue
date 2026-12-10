<!--
  ★ CrudTable —— 业务列表的通用表格

  【两个容易踩、且从代码上看不出来的坑】

  ① 用**树形表格**（treeProps 有值）时，自定义插槽里的内容容器
     **必须用 inline-flex，不能用 flex**。
     el-table 树形行的展开箭头是 cell 里的 inline-block 元素（.el-table__expand-icon），
     一旦插槽内容是块级 flex，箭头会被挤到上一行、菜单名落到下一行 ——
     看起来像「树形结构错位 / 样式没生效」，其实是自己把箭头顶下去的。
     ✅ 正确：.xxx-cell { display: inline-flex; align-items: center; vertical-align: middle; }

  ② 列宽要**装得下单元格里的内容**，否则 el-table 会显示省略号、或把内容压成一小点。
     一个默认尺寸的 el-tag 约 56px，加上单元格左右 padding（约 24px），
     标签列至少给 **80px**；只放文字的列给 60~80px 足够。
     ⚠️ 窄屏档（≤1024）如果把所有列宽压到「刚好等于容器宽」来避免横向滚动，
     就会出现「列被压扁 + 内容省略」—— 宁可让表格**横向滚动几十像素**，
     也不要让内容变形（用户要的是「看得到」，不是「塞得下」）。
-->
<template>
  <div class="crud-table">
    <el-table
      v-loading="loading"
      class="crud-table__table"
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
            :name="slotName(column)"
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
        :fixed="actionColumnFixed"
      >
        <template #default="scope">
          <slot name="action" :row="scope.row" :index="scope.$index">
            <div class="crud-table__actions">
              <el-button
                v-if="showEdit && canEdit"
                type="primary"
                link
                class="motion-pressable"
                @click="emit('row-edit', scope.row)"
              >
                编辑
              </el-button>
              <el-button
                v-if="showDelete && canDelete"
                type="danger"
                link
                class="motion-pressable"
                @click="emit('row-delete', scope.row)"
              >
                删除
              </el-button>
            </div>
          </slot>
        </template>
      </el-table-column>

      <template #empty>
        <el-empty class="crud-table__empty" :description="emptyText" :image-size="90" />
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
import { useUserStore } from "@/stores/user";
import { useViewport } from "./useViewport";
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
  /**
   * 内置操作列的固定方式。
   *
   *   'auto'（默认）—— 宽屏固定在右侧，窄屏（≤1024）自动取消固定。
   *     ★ 为什么要自动：右侧固定列是**浮在表格上层**的，
   *       窄屏下它会占掉半个视口，把中间的数据列压成一条缝。
   *       写死 fixed="right" 的老代码在手机上必然是坏的。
   *   true / 'right' —— 始终固定在右侧；
   *   false           —— 永不固定（表格整体横向滚动）。
   */
  actionFixed: {
    type: [Boolean, String] as PropType<boolean | "auto" | "right" | "left">,
    default: "auto",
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

/**
 * ★ 插槽名解析
 *
 *   规则：默认插槽名是 `col-${prop}`；
 *        `column.slot` 可以写**全名**（'col-xxx'）也可以只写**后缀**（'xxx'）——
 *        两种写法都归一到 `col-xxx`。
 *
 *   ★ 为什么要兼容后缀：
 *     之前只认全名，页面里写 `slot: "avatarUrl"`（想写后缀）时
 *     插槽名会变成 'avatarUrl'，和模板里的 `#col-avatarUrl` 对不上 ——
 *     插槽**静默不命中**，列看起来有、内容却是空的（操作列尤其致命：
 *     按钮点不到，还以为是自己没点对）。
 *     现在两种写法都能命中，这类 bug 不会再悄悄发生。
 */
const slotName = (column: CrudColumn) => {
  const raw = column?.slot;
  if (!raw) return `col-${column?.prop}`;
  return raw.startsWith("col-") ? raw : `col-${raw}`;
};

/**
 * ★ 操作列的固定方式（见 actionFixed prop）
 */
const { isCompact } = useViewport();

const actionColumnFixed = computed<boolean | string>(() => {
  const value = props.actionFixed;
  if (value === "auto") return isCompact.value ? false : "right";
  if (value === true) return "right";
  if (value === false) return false;
  return value;
});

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
  /*
   * ★ 分页区必须能换行：
   *   分页器（total + sizes + prev + pager + next + jumper）本身就有 288px，
   *   窄屏下和「刷新」按钮挤在一行会把按钮顶出容器。
   *   允许换行后，超出的部分落到下一行，而不是溢出。
   */
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
  animation: motion-fade-in var(--motion-duration-base) var(--motion-ease-out) backwards;
}

/*
 * ★ 操作列里的按钮间距统一由 gap 决定
 *   el-button 默认给相邻按钮加 `margin-left: 12px`，
 *   如果外层再用 flex gap 排布，间距会变成 8 + 12 = 20px（视觉上忽宽忽窄）。
 *   这里把按钮组改成 flex + gap，并归零按钮自带的 margin。
 */
.crud-table__actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;

  :deep(.el-button + .el-button) {
    margin-left: 0;
  }
}

/*
 * ★ 窄屏：分页器瘦身
 *   「每页条数」下拉（128px）在 390px 视口下会把「下一页」顶出分页区。
 *   窄屏直接隐藏它 —— 每页条数在窄屏上不是刚需（翻页/总数都还在）。
 */
@media screen and (max-width: 640px) {
  .crud-table__footer {
    justify-content: flex-start;

    :deep(.el-pagination__sizes) {
      display: none;
    }
  }
}

/*
 * ★ 表格行逐项进入（错峰 20ms，最多累加到第 8 行）。
 *   只有**新插入的行**会触发；已存在的行（翻页后 row-key 复用）不会重播，
 *   所以不会出现「每次翻页整张表抖一遍」。
 */
.crud-table__table {
  :deep(.el-table__body tbody tr.el-table__row) {
    animation: motion-rise-in var(--motion-duration-base) var(--motion-ease-entrance) backwards;
  }

  @for $i from 1 through 8 {
    :deep(.el-table__body tbody tr.el-table__row:nth-child(#{$i})) {
      animation-delay: #{($i - 1) * 20}ms;
    }
  }
}

/* 空态淡入 —— 空数据本身就是一个状态变化，给一点存在感 */
.crud-table__empty {
  animation: motion-fade-in var(--motion-duration-slow) var(--motion-ease-out) backwards;
}
</style>
