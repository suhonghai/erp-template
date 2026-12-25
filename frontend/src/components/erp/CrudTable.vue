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
  <div class="crud-table" :class="{ 'crud-table--fill': fillHeight && !isPhone }">
    <div v-if="!isPhone" ref="tableWrapRef" class="crud-table__table-wrap">
    <el-table
      ref="tableRef"
      v-loading="loading"
      class="crud-table__table"
      :data="data"
      :row-key="resolveRowKey"
      :default-expand-all="defaultExpandAll"
      :tree-props="treeProps"
      :max-height="tableMaxHeight"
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
        :selectable="isRowSelectable"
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
    </div>

    <!--
      ★ 手机端（≤767）：一行表格 → 一张卡片
      ────────────────────────────────────────────
      宽表格在手机上只能横着滑，一行看不全也对不上表头。
      这里把每行排成一张卡：
        标题区  = 第一列（卡片标题）
        字段区  = 其余列，逐条「列名：值」
        操作区  = 该行的操作按钮（占满一行，按钮 ≥44px 高）
      勾选框放在标题左边（可点范围 ≥44px）。
      电脑版（>767）完全走上面的 el-table，一行代码都不受影响。
    -->
    <div v-else class="crud-table__cards">
      <article
        v-for="(row, index) in data"
        :key="rowKeyValue(row)"
        class="crud-card"
      >
        <header class="crud-card__head">
          <el-checkbox
            v-if="selection"
            class="crud-card__check"
            :model-value="isSelected(row)"
            :disabled="!isRowSelectable(row)"
            @change="toggleSelect(row)"
          />
          <div class="crud-card__title">
            <slot
              :name="slotName(titleColumn)"
              :row="row"
              :column="titleColumn"
              :value="row[titleColumn.prop]"
              :index="index"
            >
              <el-tag
                v-if="titleColumn.render === 'status'"
                :type="statusType(titleColumn, row[titleColumn.prop])"
                :effect="tagEffect"
              >
                {{ statusText(titleColumn, row[titleColumn.prop]) }}
              </el-tag>
              <span v-else-if="titleColumn.render === 'index'">
                {{ index + 1 }}
              </span>
              <span v-else>{{ cellText(titleColumn, row) }}</span>
            </slot>
          </div>
        </header>

        <div v-if="cardRows.length" class="crud-card__body">
          <div
            v-for="column in cardRows"
            :key="column.prop"
            class="crud-card__row"
          >
            <span class="crud-card__label">{{ column.label }}</span>
            <span class="crud-card__value">
              <slot
                :name="slotName(column)"
                :row="row"
                :column="column"
                :value="row[column.prop]"
                :index="index"
              >
                <el-tag
                  v-if="column.render === 'status'"
                  :type="statusType(column, row[column.prop])"
                  :effect="tagEffect"
                >
                  {{ statusText(column, row[column.prop]) }}
                </el-tag>
                <span v-else-if="column.render === 'index'">
                  {{ index + 1 }}
                </span>
                <span v-else>{{ cellText(column, row) }}</span>
              </slot>
            </span>
          </div>
        </div>

        <footer v-if="actionColumn || (showEdit && canEdit) || (showDelete && canDelete)" class="crud-card__actions">
          <!-- 有「操作」列时用该列的插槽（页面把行内操作放在这一列里） -->
          <slot
            v-if="actionColumn"
            :name="slotName(actionColumn)"
            :row="row"
            :column="actionColumn"
            :value="row[actionColumn.prop]"
            :index="index"
          />
          <!-- 没有操作列时用内置的编辑 / 删除 -->
          <template v-else>
            <el-button
              v-if="showEdit && canEdit"
              type="primary"
              class="crud-card__btn motion-pressable"
              @click="emit('row-edit', row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="showDelete && canDelete"
              type="danger"
              class="crud-card__btn motion-pressable"
              @click="emit('row-delete', row)"
            >
              删除
            </el-button>
          </template>
        </footer>
      </article>

      <el-empty
        v-if="!data.length"
        class="crud-table__empty"
        :description="emptyText"
        :image-size="90"
      />
    </div>

    <div v-if="showPagination" class="crud-table__footer">
      <!-- 手机端：分页器换成三个大按钮（「上一页 / 第 x / y 页 / 下一页」） -->
      <div v-if="isPhone" class="crud-table__pager">
        <!--
          ★ 手机端也要看得到「总条数 / 每页条数」
            桌面端 el-pagination 的 layout 是 "total, sizes, prev, pager, next, jumper"，
            换成三个大按钮之后，total（"Total 4"）和 sizes（"10/page"）
            这两段文字在手机上整个没了 —— 用户不知道一共有多少条、每页放多少条。
            ★ 这里复用**同一个** el-pagination 组件、只取 total + sizes 两块：
              文案跟桌面端逐字一致（同一个 locale、同一个组件，不会各写各的）。
        -->
        <el-pagination
          class="crud-table__pager-meta"
          :total="total"
          :page-sizes="pageSizes"
          v-model:page-size="innerSize"
          layout="total, sizes"
          background
          @size-change="handleSizeChange"
        />
        <div class="crud-table__pager-row">
          <button
            type="button"
            class="crud-table__pager-btn"
            :disabled="page <= 1"
            @click="goPage(page - 1)"
          >
            上一页
          </button>
          <span class="crud-table__pager-info">
            第 {{ page }} / {{ pageCount }} 页
          </span>
          <button
            type="button"
            class="crud-table__pager-btn"
            :disabled="page >= pageCount"
            @click="goPage(page + 1)"
          >
            下一页
          </button>
        </div>
      </div>
      <el-pagination
        v-else
        class="crud-table__pagination"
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
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type PropType } from "vue";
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
  /**
   * 行是否可勾选（默认全部可勾选）。
   * 返回 false 的行：复选框禁用、点整行也不会被选中（受保护的行如超级管理员）。
   */
  rowSelectable: {
    type: Function as PropType<(row: any) => boolean>,
    default: undefined,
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
  /**
   * 表格撑满父容器剩余高度：只让表格 body 内部滚动，分页/表头固定。
   * 需要页面根容器配合（.erp-page--fill + 卡片 body 为纵向 flex）。
   */
  fillHeight: {
    type: Boolean,
    default: false,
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
  /**
   * 手机端卡片里「哪一列当标题」。
   * 留空 = 第一列。标题列不会在下面的字段区重复出现。
   */
  cardTitleProp: {
    type: String,
    default: "",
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
 *     插槽名只认全名，页面里写 `slot: "avatarUrl"`（想写后缀）时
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
const { isCompact, isPhone } = useViewport();

const actionColumnFixed = computed<boolean | string>(() => {
  const value = props.actionFixed;
  if (value === "auto") return isCompact.value ? false : "right";
  if (value === true) return "right";
  if (value === false) return false;
  return value;
});

/* ------------------------------------------------------------------
 * ★ 手机端（≤767）卡片模式
 * ------------------------------------------------------------------ */

/**
 * 卡片标题列：指定列优先，否则取第一个「有意义的」列。
 *
 * ★ 默认会跳过「序号」列（render: "index"）——
 *   很多表格第一列就是序号，直接拿它当卡片标题，卡片顶上会写个「1」，
 *   完全没意义。真正想指定别的列，页面传 cardTitleProp。
 */
const titleColumn = computed<CrudColumn>(() => {
  const list = props.columns || [];
  if (props.cardTitleProp) {
    const hit = list.find((c) => c.prop === props.cardTitleProp);
    if (hit) return hit;
  }
  const meaningful = list.find((c) => c.render !== "index") || list[0];
  return meaningful || ({ prop: "", label: "" } as CrudColumn);
});

/** 「操作」列（页面把行内操作放在这一列里） */
const actionColumn = computed<CrudColumn | undefined>(() =>
  (props.columns || []).find((c) => c.prop === "operation")
);

/** 卡片字段区：除标题列、操作列以外的所有列 */
const cardRows = computed<CrudColumn[]>(() => {
  const list = props.columns || [];
  return list.filter(
    (c) => c.prop !== titleColumn.value?.prop && c.prop !== "operation"
  );
});

/** 行是否可勾选：页面可通过 rowSelectable 禁用受保护的行（如超级管理员） */
const isRowSelectable = (row: any) =>
  props.rowSelectable ? props.rowSelectable(row) !== false : true;

/** 手机端自己维护的选中行（表格在手机端不渲染，el-table 的选中态用不上） */
const phoneSelected = ref<any[]>([]);

const isSelected = (row: any) =>
  isRowSelectable(row) && phoneSelected.value.indexOf(row) > -1;

const toggleSelect = (row: any) => {
  // 禁用行：既不能选中也不能取消（保持未选中状态）
  if (!isRowSelectable(row)) return;
  const next = isSelected(row)
    ? phoneSelected.value.filter((item) => item !== row)
    : [...phoneSelected.value, row];
  phoneSelected.value = next;
  emit("selection-change", next);
};

/**
 * el-table 的 row-key 解析函数。
 *
 * ★ 必须保证每行 key 唯一：如果直接把字符串传给 `:row-key`（例如默认的 "id"），
 *   而行数据里没有这个字段（用户列表返回的是 `userId`），所有行的 key 都是
 *   undefined —— Element Plus 会把它们当成同一行：**勾选任意一行，整页全选**。
 *   所以取不到字段时，按行对象分配一个内部 id 兜底，绝不让 key 撞车。
 */
const fallbackRowKeys = new WeakMap<object, number>();
let fallbackRowKeySeed = 0;
const resolveRowKey = (row: any): string => {
  const key = row && row[props.rowKey];
  if (key !== undefined && key !== null && key !== "") {
    return String(key);
  }
  if (row && typeof row === "object") {
    let fallback = fallbackRowKeys.get(row);
    if (fallback === undefined) {
      fallback = ++fallbackRowKeySeed;
      fallbackRowKeys.set(row, fallback);
    }
    return `__row-${fallback}`;
  }
  return `__row-${++fallbackRowKeySeed}`;
};

/** 行 key：优先用 rowKey 字段，取不到就退回按行对象分配的内部 id */
const rowKeyValue = (row: any) => resolveRowKey(row);

/** 总页数 */
const pageCount = computed(() =>
  Math.max(1, Math.ceil((props.total || 0) / (props.size || 10)))
);

/** 手机端翻页 */
const goPage = (target: number) => {
  const next = Math.min(Math.max(1, target), pageCount.value);
  innerPage.value = next;
  triggerQuery();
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

/**
 * ★ 列表数据变化（查询 / 重置 / 翻页 / 刷新 / 删除后）时清空选中：
 *   手机端卡片模式的选中态是组件内部 phoneSelected 维护的，必须主动清空并
 *   通知父页面，否则旧选中行还在，底部「已选 N 项」会残留；
 *   桌面端同时调用 el-table.clearSelection()。
 */
watch(
  () => props.data,
  () => {
    if (phoneSelected.value.length) {
      phoneSelected.value = [];
      emit("selection-change", []);
    }
    tableRef.value?.clearSelection?.();
  }
);

/* ------------------------------------------------------------------
 * ★ 表格内部滚动（fillHeight）：
 *   表格外层高度由 flex 父容器分配，这里用 ResizeObserver 量出可用高度，
 *   传给 el-table 的 max-height —— 表头/分页固定，只有表格 body 滚动。
 * ------------------------------------------------------------------ */
const tableRef = ref<any>(null);
const tableWrapRef = ref<HTMLElement | null>(null);
const tableMaxHeight = ref<number | undefined>(undefined);
let tableResizeObserver: ResizeObserver | null = null;

const updateTableMaxHeight = () => {
  if (!props.fillHeight || isPhone.value || !tableWrapRef.value) {
    tableMaxHeight.value = undefined;
    return;
  }
  const height = Math.floor(tableWrapRef.value.clientHeight);
  tableMaxHeight.value = height > 0 ? height : undefined;
};

onMounted(() => {
  nextTick(updateTableMaxHeight);
  if (typeof ResizeObserver !== "undefined" && tableWrapRef.value) {
    tableResizeObserver = new ResizeObserver(() => updateTableMaxHeight());
    tableResizeObserver.observe(tableWrapRef.value);
  }
  window.addEventListener("resize", updateTableMaxHeight, { passive: true });
});

onBeforeUnmount(() => {
  tableResizeObserver?.disconnect();
  tableResizeObserver = null;
  window.removeEventListener("resize", updateTableMaxHeight);
});

watch(
  () => [props.fillHeight, props.data?.length, props.size, props.total],
  () => nextTick(updateTableMaxHeight)
);
</script>

<style lang="scss" scoped>

.crud-table__table-wrap {
  width: 100%;
}

/*
 * ★ 撑满剩余高度模式（配合页面 .erp-page--fill）：
 *   整个页面固定一屏，只有表格 body 内部出现纵向滚动条，分页始终可见。
 */
.crud-table--fill {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;

  .crud-table__table-wrap {
    flex: 1 1 0;
    min-height: 0;
    overflow: hidden;
  }

  .crud-table__footer {
    flex: 0 0 auto;
  }
}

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
 *   ★ 只隐藏**桌面版**分页器里的那一份：
 *     手机版分页器（.crud-table__pager-meta）里的 sizes 是
 *     「总条数 / 每页条数」信息的一部分，不能一起藏掉。
 */
@media screen and (max-width: 640px) {
  .crud-table__footer {
    justify-content: flex-start;

    :deep(.crud-table__pagination .el-pagination__sizes) {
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

/*
 * ============================================================
 * ★ 手机端（≤767）卡片样式
 *
 *   一行表格 → 一张卡片：
 *     标题区（勾选框 + 标题）→ 字段区（列名：值）→ 操作区（占满一行）
 *   尺寸按「手指能点准」来：勾选框和按钮的可点范围都 ≥44px。
 * ============================================================
 */
.crud-table__cards {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.crud-card {
  padding: 12px 14px;
  border: 1px solid rgba(38, 51, 84, 0.1);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.72);
  box-shadow: 0 4px 14px rgba(24, 34, 58, 0.06);
}

.crud-card__head {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 32px;
}

/* 勾选框：可点范围撑到 44×44，但视觉上还是一个小方块 */
.crud-card__check {
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin: -6px 0 -6px -10px;
  flex: 0 0 44px;
}

.crud-card__title {
  flex: 1;
  min-width: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--erp-side-ink-strong);
  word-break: break-word;
}

.crud-card__body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
}

.crud-card__row {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 14px;
  line-height: 1.5;
}

.crud-card__label {
  flex: 0 0 64px;
  font-size: 13px;
  color: var(--erp-side-ink-soft);
}

.crud-card__value {
  flex: 1;
  min-width: 0;
  color: var(--erp-side-ink);
  word-break: break-word;
}

/* 操作区：按钮占满一行，高度 ≥44px */
.crud-card__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid rgba(38, 51, 84, 0.08);

  :deep(.el-button) {
    flex: 1 1 auto;
    min-height: 44px;
    margin-left: 0 !important;
    margin-right: 0;
  }
}

/* 手机端分页：总条数 / 每页条数 + 上一页 / 第 x / y 页 / 下一页 */
.crud-table__pager {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  width: 100%;
}

/* 总条数 + 每页条数（复用 el-pagination 的 total / sizes 两块） */
.crud-table__pager-meta {
  justify-content: flex-start;
}

/* 三个大按钮那一行 */
.crud-table__pager-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
}

.crud-table__pager-btn {
  flex: 0 0 auto;
  min-height: 44px;
  padding: 0 18px;
  border: 1px solid rgba(38, 51, 84, 0.14);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.8);
  color: var(--erp-side-ink-strong);
  font-size: 15px;
  cursor: pointer;

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.crud-table__pager-info {
  flex: 1;
  text-align: center;
  font-size: 14px;
  color: var(--erp-side-ink-soft);
}
</style>
