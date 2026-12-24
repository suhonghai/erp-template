<template>
  <div
    ref="rootRef"
    class="erp-overflow-actions"
    :class="[`erp-overflow-actions--${variant}`, { 'is-measuring': !layoutReady }]"
    :style="{ gap: `${gap}px` }"
  >
    <div ref="rowRef" class="erp-overflow-actions__row" :style="{ gap: `${gap}px` }">
      <el-button
        v-for="action in visibleActions"
        :key="action.key"
        class="erp-overflow-actions__item motion-pressable"
        :type="action.type || (variant === 'link' ? 'primary' : 'default')"
        :link="variant === 'link'"
        :disabled="action.disabled"
        :title="action.title"
        @click="triggerAction(action)"
      >
        <el-icon v-if="action.icon" class="erp-overflow-actions__icon">
          <component :is="action.icon" />
        </el-icon>
        <span>{{ action.label }}</span>
      </el-button>

      <ErpDropdown
        v-if="hiddenActions.length"
        :options="dropdownOptions"
        :trigger="trigger"
        :placement="placement"
        @command="handleCommand"
      >
        <el-button
          class="erp-overflow-actions__more"
          :type="variant === 'link' ? 'primary' : 'default'"
          :link="variant === 'link'"
        >
          更多
          <el-icon class="erp-overflow-actions__more-icon"><ArrowDown /></el-icon>
        </el-button>
      </ErpDropdown>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * ★ ErpOverflowActions —— 公共「按钮太多自动折叠」组件
 *
 *   一行放得下就全部显示；放不下时保留前面放得下的按钮，
 *   其余收进「更多」下拉菜单（复用 ErpDropdown，玻璃浮层样式跟随主题）。
 *
 *   适用场景：
 *     - 列表页工具栏（新增 / 批量启用 / 批量禁用 / 导出…）
 *     - 表格操作列（编辑 / 删除 / 分配权限 / 分配菜单…）
 *
 *   用法：
 *     <erp-overflow-actions :actions="toolbarActions" />
 *     <erp-overflow-actions variant="link" :actions="rowActions(row)" />
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type PropType } from "vue";
import { ArrowDown } from "@element-plus/icons-vue";
import ErpDropdown from "./ErpDropdown.vue";
import { useUserStore } from "@/stores/user";
import type { ErpDropdownOption, OverflowAction } from "./types";

defineOptions({
  name: "ErpOverflowActions",
});

const props = defineProps({
  /** 操作项列表（按顺序排列） */
  actions: {
    type: Array as PropType<OverflowAction[]>,
    default: () => [],
  },
  /** 按钮变体：普通按钮 / 表格行内 link 文字按钮 */
  variant: {
    type: String as PropType<"button" | "link">,
    default: "button",
  },
  /** 「更多」下拉触发方式 */
  trigger: {
    type: String as PropType<"hover" | "click">,
    default: "click",
  },
  /** 「更多」下拉位置 */
  placement: {
    type: String as PropType<
      "top" | "top-start" | "top-end" | "bottom" | "bottom-start" | "bottom-end"
    >,
    default: "bottom-end",
  },
  /** 按钮之间的间距（px） */
  gap: {
    type: Number,
    default: 8,
  },
  /** 最多直接展示多少个（0 = 自动按宽度） */
  maxVisible: {
    type: Number,
    default: 0,
  },
});

const emit = defineEmits<{
  (e: "select", action: OverflowAction): void;
}>();

const userStore = useUserStore();
const rootRef = ref<HTMLElement | null>(null);
const rowRef = ref<HTMLElement | null>(null);
const visibleCount = ref<number>(0);
const layoutReady = ref(false);
let cachedWidths: number[] = [];
let resizeObserver: ResizeObserver | null = null;

/** 按权限过滤后的操作项 */
const availableActions = computed<OverflowAction[]>(() =>
  (props.actions || []).filter(
    (action) => action && (!action.permission || userStore.hasPermission(action.permission))
  )
);

const visibleActions = computed<OverflowAction[]>(() =>
  availableActions.value.slice(0, Math.max(0, visibleCount.value))
);

const hiddenActions = computed<OverflowAction[]>(() =>
  availableActions.value.slice(Math.max(0, visibleCount.value))
);

const dropdownOptions = computed<ErpDropdownOption[]>(() =>
  hiddenActions.value.map((action) => ({
    value: action.key,
    label: action.label,
    icon: action.icon,
    disabled: action.disabled,
    danger: action.danger || action.type === "danger",
  }))
);

const triggerAction = (action: OverflowAction) => {
  if (!action || action.disabled) return;
  emit("select", action);
  action.onClick?.();
};

const handleCommand = (command: any) => {
  const action = hiddenActions.value.find((item) => item.key === command);
  if (action) triggerAction(action);
};

/** 「更多」触发器占位宽度（含它前面的 gap） */
const moreReserve = computed(() =>
  props.variant === "link" ? 72 : 96
);

const measureVisible = () => {
  const all = availableActions.value;
  const root = rootRef.value;
  if (!root) return;
  const containerWidth = root.clientWidth;
  // jsdom / 未布局：不折叠，保持全部显示（测试环境也走这条）
  if (!containerWidth) {
    visibleCount.value = all.length;
    layoutReady.value = true;
    return;
  }

  const itemEls = Array.from(
    rowRef.value?.querySelectorAll<HTMLElement>(".erp-overflow-actions__item") || []
  );
  if (itemEls.length === all.length) {
    cachedWidths = itemEls.map((el) => el.offsetWidth);
  } else if (cachedWidths.length !== all.length) {
    // 操作项变了：先全部展开量一遍
    visibleCount.value = all.length;
    nextTick(() => requestAnimationFrame(() => measureVisible()));
    return;
  }

  const gap = Number(props.gap) || 0;
  const cap = Number(props.maxVisible) > 0 ? Number(props.maxVisible) : all.length;
  const totalWidth = cachedWidths.reduce((sum, w, i) => sum + w + (i > 0 ? gap : 0), 0);

  let count = all.length;
  if (totalWidth > containerWidth) {
    const reserve = moreReserve.value;
    const available = Math.max(0, containerWidth - reserve);
    let used = 0;
    count = 0;
    for (const width of cachedWidths) {
      if (count >= cap) break;
      const next = used + (count > 0 ? gap : 0) + width;
      if (next <= available) {
        used = next;
        count += 1;
      } else {
        break;
      }
    }
  }
  count = Math.min(count, cap);
  visibleCount.value = Math.max(0, count);
  layoutReady.value = true;
  nextTick(verifySingleRow);
};

/** 渲染后再校验一次是否真的没溢出，超出就再收一个 */
const verifySingleRow = () => {
  const root = rootRef.value;
  const row = rowRef.value;
  if (!root || !row) return;
  const rootWidth = root.clientWidth;
  if (!rootWidth) return;
  // row 有 overflow:hidden，用 scrollWidth 判断内容是否超出
  if (row.scrollWidth > rootWidth + 1 && visibleCount.value > 0) {
    visibleCount.value -= 1;
    nextTick(verifySingleRow);
  }
};

const resetMeasurement = () => {
  cachedWidths = [];
  layoutReady.value = false;
  visibleCount.value = availableActions.value.length;
  nextTick(() => {
    measureVisible();
    observeRoot();
  });
};

const observeRoot = () => {
  resizeObserver?.disconnect();
  resizeObserver = null;
  if (typeof ResizeObserver === "undefined" || !rootRef.value) return;
  resizeObserver = new ResizeObserver(() => measureVisible());
  resizeObserver.observe(rootRef.value);
};

watch(
  () => availableActions.value.map((a) => a.key).join("|"),
  () => resetMeasurement()
);

watch(
  () => props.variant,
  () => resetMeasurement()
);

onMounted(() => {
  nextTick(() => {
    measureVisible();
    observeRoot();
  });
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  resizeObserver = null;
});
</script>

<style lang="scss" scoped>
.erp-overflow-actions {
  width: 100%;
  min-width: 0;

  &.is-measuring {
    visibility: hidden;
  }

  &__row {
    display: flex;
    align-items: center;
    flex-wrap: nowrap;
    overflow: hidden;
    min-width: 0;
  }

  &__item,
  &__more {
    flex: 0 0 auto;
    white-space: nowrap;
  }

  /* Element 按钮默认会给相邻按钮加 margin-left，这里交给 flex gap 统一控制 */
  &__row :deep(.el-button + .el-button) {
    margin-left: 0;
  }

  &__row :deep(.gp-anchor) {
    flex: 0 0 auto;
  }

  &__icon {
    margin-right: 4px;
  }

  &__more-icon {
    margin-left: 4px;
  }
}

/* 行内文字按钮变体：内容居中，宽度仍占满单元格以便准确测量/折叠 */
.erp-overflow-actions--link {
  width: 100%;

  .erp-overflow-actions__row {
    justify-content: center;
  }
}
</style>
