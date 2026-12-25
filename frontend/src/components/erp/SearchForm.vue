<template>
  <!--
    ★ 手机端（≤767）：关键词搜索框留在外面，其余条件收进底部筛选面板
    ────────────────────────────────────────────────────────────────
    手机上把所有筛选项平铺出来会把列表挤到屏幕外，
    而且没法快速扫一眼「现在按什么筛的」。
    所以：
      外面  —— 关键词输入框 + 「筛选」按钮（带已选条件数量）+ 已选条件小标签
      里面  —— 从底部弹出的筛选面板，一项一行，底部固定「重置 / 确定」
    电脑 / 平板走下面的老表单（一行代码没动）。
  -->
  <div v-if="isPhone" class="search-form search-form--phone">
    <div class="search-form__mobile-row">
      <!--
        ★ 手机端：关键字输入框**带可见的标签**
          （电脑档是 el-form-item 的 label，手机档以前只有 placeholder，
            用户看不到「关键字」这三个字 —— 检查脚本判为
            「电脑上有、手机上找不到的文字：关键字」）。
          ★ 结构不变：关键字搜索框仍然留在筛选面板**外面**，
            只是给它补了个标签（标签在上、控件在下，跟电脑档一致）。
      -->
      <div v-if="keywordField" class="search-form__keyword-field">
        <span class="search-form__keyword-label">{{ keywordField.label }}</span>
        <el-input
          class="search-form__keyword"
          :model-value="form[keywordField.prop]"
          :placeholder="keywordField.placeholder || `请输入${keywordField.label}`"
          clearable
          @update:model-value="setValue(keywordField.prop, $event)"
          @keyup.enter="emit('search')"
        />
      </div>
      <button
        type="button"
        class="search-form__filter erp-filter-toggle"
        @click="openSheet"
      >
        <Filter class="search-form__filter-icon" />
        <span>筛选</span>
        <span v-if="activeChips.length" class="search-form__filter-count">
          {{ activeChips.length }}
        </span>
      </button>
      <button
        type="button"
        class="search-form__query"
        :disabled="loading"
        @click="emit('search')"
      >
        查询
      </button>
    </div>

    <!-- 已选条件：能一眼看见，也能点掉 -->
    <div v-if="activeChips.length" class="search-form__chips">
      <button
        v-for="chip in activeChips"
        :key="chip.prop"
        type="button"
        class="search-form__chip"
        @click="clearField(chip.prop)"
      >
        <span class="search-form__chip-text">{{ chip.label }}：{{ chip.text }}</span>
        <Close class="search-form__chip-close" />
      </button>
    </div>

    <!-- 底部筛选面板 -->
    <Teleport to="body">
      <Transition name="erp-sheet-fade">
        <div v-if="sheetOpen" class="erp-sheet">
          <div class="erp-sheet__mask" @click="closeSheet" />
          <div
            class="erp-sheet__panel search-form__sheet"
            role="dialog"
            aria-label="筛选条件"
          >
            <div class="erp-sheet__head">
              <span class="erp-sheet__title">筛选条件</span>
              <button
                type="button"
                class="erp-sheet__close"
                aria-label="关闭筛选"
                @click="closeSheet"
              >
                <Close />
              </button>
            </div>

            <div class="erp-sheet__body">
              <el-form-item
                v-for="field in sheetFields"
                :key="field.prop"
                class="search-form__field"
                :label="field.label"
              >
                <search-form-field
                  :field="field"
                  :model-value="form[field.prop]"
                  @update:model-value="setValue(field.prop, $event)"
                />
              </el-form-item>
            </div>

            <div class="erp-sheet__foot">
              <button
                type="button"
                class="erp-sheet__btn"
                @click="handleSheetReset"
              >
                重置
              </button>
              <button
                type="button"
                class="erp-sheet__btn is-primary"
                @click="handleSheetConfirm"
              >
                确定
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>

  <!-- ★ 电脑 / 平板：行内表单（保持原样） -->
  <el-form
    v-else
    ref="formRef"
    class="search-form"
    :inline="inline"
    :style="{ visibility: layoutReady ? 'visible' : 'hidden' }"
    @submit.prevent
  >
    <el-form-item
      v-for="field in visibleFields"
      :key="field.prop"
      class="search-form__field"
      :label="field.label"
    >
      <search-form-field
        :field="field"
        :model-value="form[field.prop]"
        @update:model-value="setValue(field.prop, $event)"
      />
    </el-form-item>

    <el-form-item class="search-form__actions">
      <!--
        ★ 条件太多时折叠：只展示前 maxVisibleFields 项，其余收进下方浮层。
          鼠标悬停「更多筛选」时在按钮下方弹出整块面板，只展示折叠掉的筛选条件（可直接编辑）。
          面板里不再放查询/重置按钮，也不重复展示外面已经出现的条件。
      -->
      <GlassPopover
        v-if="hasMoreFields"
        ref="filterPopoverRef"
        trigger="hover"
        placement="bottom-end"
        :width="popoverWidth"
        :offset="8"
        :max-height="460"
        hover-guard-selector=".el-popper"
        ignore-outside-selector=".el-popper"
      >
        <template #trigger>
          <el-button class="search-form__collapse-btn motion-pressable">
            更多筛选
            <el-icon class="search-form__collapse-icon"><ArrowDown /></el-icon>
          </el-button>
        </template>
        <div class="search-form__popover">
          <el-form
            class="search-form__popover-form"
            :label-width="`${popoverLabelWidth}px`"
            :style="{
              gridTemplateColumns: `repeat(${popoverColumns}, minmax(0, 1fr))`,
            }"
            @submit.prevent
          >
            <el-form-item
              v-for="field in collapsedFields"
              :key="field.prop"
              class="search-form__field"
              :class="{ 'is-wide': field.type === 'daterange' }"
              :label="field.label"
            >
              <search-form-field
                :field="field"
                :model-value="form[field.prop]"
                @update:model-value="setValue(field.prop, $event)"
              />
            </el-form-item>
          </el-form>
        </div>
      </GlassPopover>

      <el-button
        type="primary"
        class="motion-pressable"
        :loading="loading"
        @click="emit('search')"
      >
        查询
      </el-button>
      <el-button class="motion-pressable" @click="handleReset">重置</el-button>
    </el-form-item>
  </el-form>
</template>

<script setup lang="ts">
/**
 * ★ ERP 通用查询区组件
 *   纯表单组件，不自带取数逻辑 —— 查询条件由父页面通过 v-model 持有。
 *   fields: [{ prop, label, type, options, placeholder }]
 *   type 支持 input / select / date / daterange / tree
 *
 *   ★ 手机端（≤767）走另一套：关键词留在外面，其余条件进底部筛选面板。
 */
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
  type PropType,
} from "vue";
import { ArrowDown, Close, Filter } from "@element-plus/icons-vue";
import GlassPopover from "@/components/GlassPopover.vue";
import SearchFormField from "./SearchFormField.vue";
import { useViewport } from "./useViewport";
import type { SearchField, SearchFieldOption } from "./types";

defineOptions({
  name: "SearchForm",
});

const props = defineProps({
  /** 字段定义 */
  fields: {
    type: Array as PropType<SearchField[]>,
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
  /**
   * 桌面/平板最多直接展示多少个条件。
   * 默认 0 = 自动按「一行是否放得下」计算：放不下才折叠进「更多筛选」浮层；
   * 传正整数则额外限制最多直接展示的个数。
   * 手机端仍然走底部筛选面板（不走这个阈值）。
   */
  maxVisibleFields: {
    type: Number,
    default: 0,
  },
});

const emit = defineEmits(["update:modelValue", "search", "reset"]);

const { isPhone } = useViewport();

const form = reactive<any>({});
const filterPopoverRef = ref<any>(null);
const formRef = ref<any>(null);
/** 搜索表单可用宽度（浮层最大宽度不能超过它） */
const formWidth = ref<number>(0);

/* ------------------------------------------------------------------
 * ★ 条件折叠：按「一行放不放得下」动态计算
 *   默认所有条件都先在一行里量一次宽度，放得下就全展示；
 *   放不下时保留尽可能多的完整条件，其余收进「更多筛选」浮层。
 * ------------------------------------------------------------------ */
const visibleCount = ref<number>((props.fields || []).length);
const layoutReady = ref(false);
let cachedFieldWidths: number[] = [];
let resizeObserver: ResizeObserver | null = null;

/** 字段项实际占位宽度（含它与相邻项的 margin） */
const measureFieldWidth = (el: HTMLElement): number => {
  const style = window.getComputedStyle(el);
  return (
    el.offsetWidth +
    (parseFloat(style.marginLeft) || 0) +
    (parseFloat(style.marginRight) || 0)
  );
};

/** 基础按钮（查询/重置）占位宽度；额外为「更多筛选」按钮预留 */
const measureBaseActionsWidth = (root: HTMLElement): number => {
  const actions = root.querySelector<HTMLElement>(".search-form__actions");
  if (!actions) return 200;
  const buttons = Array.from(
    actions.querySelectorAll<HTMLElement>(
      ".el-button:not(.search-form__collapse-btn)"
    )
  );
  const buttonsWidth = buttons.reduce(
    (sum, button, index) => sum + button.offsetWidth + (index > 0 ? 12 : 0),
    0
  );
  const style = window.getComputedStyle(actions);
  return (
    buttonsWidth +
    (parseFloat(style.marginLeft) || 0) +
    (parseFloat(style.marginRight) || 0)
  );
};

const MORE_BUTTON_RESERVE = 122;

/** 测量并更新直接展示的字段数量 */
const measureVisibleFields = () => {
  const all = props.fields || [];
  if (isPhone.value) {
    visibleCount.value = all.length;
    layoutReady.value = true;
    return;
  }
  const root = formRef.value?.$el as HTMLElement | undefined;
  if (!root) return;
  const containerWidth = root.clientWidth;
  formWidth.value = containerWidth;
  // jsdom / 未布局环境量不到宽度：不做折叠，保持全部展示（测试环境也走这条）
  if (!containerWidth) {
    visibleCount.value = all.length;
    layoutReady.value = true;
    return;
  }

  const fieldEls = Array.from(
    root.querySelectorAll<HTMLElement>(":scope > .search-form__field")
  );
  if (fieldEls.length === all.length) {
    cachedFieldWidths = fieldEls.map(measureFieldWidth);
  } else if (cachedFieldWidths.length !== all.length) {
    // 字段列表变了：先全部展开再量一次
    visibleCount.value = all.length;
    nextTick(() => requestAnimationFrame(() => measureVisibleFields()));
    return;
  }

  const baseActionsWidth = measureBaseActionsWidth(root);
  const totalFieldsWidth = cachedFieldWidths.reduce((sum, w) => sum + w, 0);
  const cap =
    Number(props.maxVisibleFields) > 0
      ? Number(props.maxVisibleFields)
      : all.length;

  let count = all.length;
  if (totalFieldsWidth + baseActionsWidth > containerWidth) {
    let used = baseActionsWidth + MORE_BUTTON_RESERVE;
    count = 0;
    for (const width of cachedFieldWidths) {
      if (count >= cap) break;
      if (count === 0 || used + width <= containerWidth) {
        used += width;
        count += 1;
      } else {
        break;
      }
    }
    count = Math.max(1, count);
  }
  count = Math.min(count, cap);
  visibleCount.value = Math.max(1, count);
  layoutReady.value = true;
  // 渲染后校验：如果因为字体/间距误差仍然换行了，就再收一个条件
  nextTick(verifySingleRow);
};

/** 校验当前展示的字段 + 按钮是否严格在同一个行内（防止任何像素误差导致换行） */
const verifySingleRow = () => {
  if (isPhone.value) return;
  const root = formRef.value?.$el as HTMLElement | undefined;
  if (!root) return;
  const fieldEls = Array.from(
    root.querySelectorAll<HTMLElement>(":scope > .search-form__field")
  );
  const actions = root.querySelector<HTMLElement>(".search-form__actions");
  if (!fieldEls.length || !actions) return;
  const firstTop = fieldEls[0].getBoundingClientRect().top;
  const wrapped =
    fieldEls.some(
      (el) => Math.abs(el.getBoundingClientRect().top - firstTop) > 2
    ) || Math.abs(actions.getBoundingClientRect().top - firstTop) > 2;
  if (wrapped && visibleCount.value > 1) {
    visibleCount.value -= 1;
    nextTick(verifySingleRow);
  }
};

const hasMoreFields = computed(
  () => (props.fields || []).length > visibleCount.value
);

/** 桌面端行内表单实际直接展示的字段 */
const visibleFields = computed<SearchField[]>(() => {
  const all = props.fields || [];
  if (!hasMoreFields.value) return all;
  return all.slice(0, visibleCount.value);
});

/** 折叠进「更多筛选」浮层的字段（只放外面没展示过的） */
const collapsedFields = computed<SearchField[]>(() => {
  const all = props.fields || [];
  if (!hasMoreFields.value) return [];
  return all.slice(visibleCount.value);
});

/** 浮层标签宽度：按最长 label 的字数估算，避免固定 88px 浪费宽度 */
const popoverLabelWidth = computed(() => {
  const maxLen = collapsedFields.value.reduce(
    (max, field) => Math.max(max, String(field.label || "").length),
    2
  );
  return Math.max(60, Math.min(104, maxLen * 14 + 24));
});

const POPOVER_COL_GAP = 16;
const POPOVER_PADDING_X = 28; // 左右 padding 14 * 2
const POPOVER_SIMPLE_CONTROL_WIDTH = 150;
const POPOVER_WIDE_CONTROL_WIDTH = 280;

/** 简单字段实际需要的列数（daterange 独占一行，不占列） */
const popoverSimpleCount = computed(
  () => collapsedFields.value.filter((field) => field.type !== "daterange").length
);

/** 根据列数与内容计算浮层期望宽度 */
const desiredPopoverWidth = (cols: number) => {
  const labelW = popoverLabelWidth.value;
  const simpleFieldWidth = labelW + POPOVER_SIMPLE_CONTROL_WIDTH;
  const simpleRowWidth =
    cols * simpleFieldWidth + Math.max(0, cols - 1) * POPOVER_COL_GAP;
  const hasWide = collapsedFields.value.some((field) => field.type === "daterange");
  const wideRowWidth = hasWide ? labelW + POPOVER_WIDE_CONTROL_WIDTH : 0;
  return Math.max(simpleRowWidth, wideRowWidth) + POPOVER_PADDING_X;
};

/**
 * 浮层列数：按内部简单条件数量自适应（1 个 1 列、2 个 2 列、3 个及以上最多 3 列），
 * 如果超出搜索表单可用宽度就自动降列。
 */
const popoverColumns = computed(() => {
  const simple = popoverSimpleCount.value;
  let cols = simple <= 0 ? 1 : Math.min(3, simple);
  const max = formWidth.value > 0 ? Math.floor(formWidth.value) : Infinity;
  while (cols > 1 && desiredPopoverWidth(cols) > max) {
    cols -= 1;
  }
  return cols;
});

/**
 * 浮层宽度：按内部条件数量/类型自适应，最多不超过搜索表单宽度。
 */
const popoverWidth = computed(() => {
  const desired = desiredPopoverWidth(popoverColumns.value);
  const formMax = formWidth.value > 0 ? Math.max(240, Math.floor(formWidth.value)) : desired;
  return Math.min(desired, formMax);
});

const resetMeasurement = () => {
  cachedFieldWidths = [];
  layoutReady.value = false;
  visibleCount.value = (props.fields || []).length;
  nextTick(() => {
    measureVisibleFields();
    observeFormRoot();
  });
};

const observeFormRoot = () => {
  resizeObserver?.disconnect();
  resizeObserver = null;
  if (isPhone.value || typeof ResizeObserver === "undefined") return;
  const root = formRef.value?.$el as HTMLElement | undefined;
  if (!root) return;
  resizeObserver = new ResizeObserver(() => measureVisibleFields());
  resizeObserver.observe(root);
};

watch(
  () => (props.fields || []).map((f) => f.prop).join("|"),
  () => resetMeasurement()
);

watch(isPhone, () => resetMeasurement());

onMounted(() => {
  nextTick(() => {
    measureVisibleFields();
    observeFormRoot();
  });
  window.addEventListener("resize", measureVisibleFields, { passive: true });
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  resizeObserver = null;
  window.removeEventListener("resize", measureVisibleFields);
  unlockPageScroll();
});

/** 把外部查询条件同步进本地表单 */
const syncFromProps = (value: any) => {
  Object.keys(form).forEach((key: any) => delete form[key]);
  Object.assign(form, value || {});
};

watch(() => props.modelValue, syncFromProps, { immediate: true, deep: true });

/** 统一兼容 [{label,value}] 与 ['a','b'] 两种 options 写法 */
const normalizeOptions = (options: SearchField["options"]): SearchFieldOption[] => {
  if (!Array.isArray(options)) return [];
  return options.map((option) =>
    option !== null && typeof option === "object"
      ? option
      : { label: String(option), value: option }
  );
};

const setValue = (prop: string, value: any) => {
  form[prop] = value;
  emit("update:modelValue", { ...form });
};

const handleReset = () => {
  Object.keys(form).forEach((key: any) => delete form[key]);
  emit("update:modelValue", {});
  emit("reset");
};


/* ------------------------------------------------------------------
 * ★ 手机端：关键词 + 底部筛选面板
 * ------------------------------------------------------------------ */

/** 筛选面板是否打开 */
const sheetOpen = ref(false);

/**
 * 筛选面板打开时锁住后面页面的滚动：
 * 只允许面板内部滚动（.erp-sheet__body），关闭/卸载时恢复。
 */
let savedBodyOverflow = "";
let savedHtmlOverflow = "";
let pageScrollLocked = false;
const lockPageScroll = () => {
  if (pageScrollLocked || typeof document === "undefined") return;
  savedBodyOverflow = document.body.style.overflow;
  savedHtmlOverflow = document.documentElement.style.overflow;
  document.body.style.overflow = "hidden";
  document.documentElement.style.overflow = "hidden";
  pageScrollLocked = true;
};
const unlockPageScroll = () => {
  if (!pageScrollLocked || typeof document === "undefined") return;
  document.body.style.overflow = savedBodyOverflow;
  document.documentElement.style.overflow = savedHtmlOverflow;
  pageScrollLocked = false;
};
watch(sheetOpen, (open) => {
  if (open) lockPageScroll();
  else unlockPageScroll();
});

/** 第一个字段当关键词（留在外面的那一个） */
const keywordField = computed<SearchField | undefined>(() =>
  props.fields && props.fields.length ? props.fields[0] : undefined
);

/**
 * 面板里放**关键词以外**的字段。
 *
 * ★ 关键词只留在外面那个输入框里：
 *   两边都放一个「关键字」输入框看着重复（用户反馈过），
 *   外面那个已经能直接输入 + 回车查询了。
 */
const sheetFields = computed<SearchField[]>(() =>
  props.fields ? props.fields.slice(1) : []
);

/** 已选条件（关键词之外） */
const activeChips = computed(() => {
  const list = props.fields || [];
  return list.slice(1).reduce((acc: any[], field) => {
    const value = form[field.prop];
    if (value === undefined || value === null || value === "") return acc;
    acc.push({
      prop: field.prop,
      label: field.label,
      text: valueText(field, value),
    });
    return acc;
  }, []);
});

/** 把字段值转成人能读的短文本 */
const valueText = (field: SearchField, value: any) => {
  if (Array.isArray(value)) {
    return value.map((item) => String(item)).join(" ~ ");
  }
  if (field.type === "select") {
    const options = normalizeOptions(field.options);
    const hit = options.find(
      (option) => String(option.value) === String(value)
    );
    return hit ? hit.label : String(value);
  }
  return String(value);
};

/** 点掉某个已选条件 */
const clearField = (prop: string) => {
  delete form[prop];
  emit("update:modelValue", { ...form });
};

const openSheet = () => {
  sheetOpen.value = true;
};

const closeSheet = () => {
  sheetOpen.value = false;
};

/** 面板「确定」：把条件带出去并查询 */
const handleSheetConfirm = () => {
  closeSheet();
  emit("search");
};

/** 面板「重置」：清空全部条件并查询 */
const handleSheetReset = () => {
  Object.keys(form).forEach((key: any) => delete form[key]);
  emit("update:modelValue", {});
  closeSheet();
  emit("search");
};
</script>

<style lang="scss" scoped>
.search-form {
  /*
   * ★ 查询条件逐项进入（错峰 20ms，最多 8 项）。
   *   查询区是页面里最先被看到的东西 —— 逐项浮现能让用户注意到
   *   「这里有几个筛选项」，但幅度必须小（4px），不能像营销页那样飞进来。
   */
  .el-form-item {
    /* Element 行内表单默认给每项 32px 的右边距，太占宽度导致明明放得下也折叠 */
    margin-right: 12px;
    margin-bottom: 0;
    animation: motion-rise-in var(--motion-duration-base) var(--motion-ease-entrance) backwards;
  }

  @for $i from 1 through 8 {
    .el-form-item:nth-child(#{$i}) {
      animation-delay: #{($i - 1) * 20ms};
    }
  }

  &__actions {
    margin-left: 8px;

    /*
     * ★ 操作按钮区用 flex gap 统一间距：
     *   更多筛选按钮外面包着 GlassPopover 的 .gp-anchor（span）,
     *   Element 自带的 `.el-button + .el-button { margin-left: 12px }`
     *   命中不到 span 后面的相邻按钮，会出现按钮贴在一起。
     */
    :deep(.el-form-item__content) {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
    }

    :deep(.el-button + .el-button) {
      margin-left: 0;
    }
  }
}

/*
 * ★ 窄屏查询表单：一行一个表单项
 *
 *   `el-form` 的 inline 模式是「行内表单」：.el-form-item 是 inline-flex，
 *   窄屏下两个表单项会并排、控件被压扁成一团。
 *
 *   这里在 ≤768px 时把每个表单项拉成整行：
 *   .el-form--inline 本身就是 `display:flex; flex-wrap:wrap`，
 *   表单项作为 flex item 已经是块级的 —— 只要 `width:100%` + 去掉
 *   `margin-right`，就会自然地一行一个。
 *
 *   ★ 用 :deep() 的原因：.el-form-item__content / .el-form-item__label
 *     是 ElFormItem 的**内部**元素，拿不到本组件的 scope id，
 *     不加 :deep() 匹配不到（.el-input 是 ElInput 的根元素，可以直接命中）。
 */
@media screen and (max-width: 768px) {
  .search-form {
    /*
     * ★ 窄屏改成「标签在上、控件在下」的垂直堆叠。
     *   「标签在左 + 控件拉满整行」的比例失调、视觉空旷。
     *
     *   ★ .el-form-item__label / .el-form-item__content 是 ElFormItem 的
     *     **内部**元素，拿不到本组件的 scope id —— 必须用 :deep()。
     */
    .el-form-item {
      display: block;
      width: 100%;
      margin-right: 0;
      /*
       * ★ 必须补回垂直间距 —— 基础样式里是 `margin-bottom: 0`
       *   （inline 布局时一行挤在一起，不需要间距）。
       *   切成「标签在上、控件在下」的堆叠后，项与项之间零间距，
       *   按钮组会紧贴在最后一个输入框下面，看起来像它的附属物。
       */
      margin-bottom: 14px;
    }

    :deep(.el-form-item__label) {
      width: auto !important;
      display: block;
      text-align: left;
      margin-bottom: 4px;
      padding-right: 0;
    }

    :deep(.el-form-item__content) {
      margin-left: 0 !important;
      min-width: 0;
    }

    :deep(.el-input),
    :deep(.el-select),
    :deep(.el-date-editor) {
      width: 100%;
    }

    &__actions {
      margin-left: 0;
      // ★ 按钮组与「查询条件」拉开距离。
      //   用 border-top 分隔时，但 .el-form-item 是行内块 ——
      //   线只画了按钮组那么宽，右侧拖出一截孤零零的线，反而更难看。
      //   ★ 相邻 margin 会折叠（取较大值），所以这里必须 > 上一项的 14px，
      //   否则折叠后还是 14px，跟普通项间距一样、层次没拉开。
      margin-top: 20px;
    }
  }
}

/*
 * ★ 中等宽度（769~1200）：控件不许无限拉长
 *   窄屏媒体查询只覆盖 ≤768；一旦超过 768 就回到 inline 布局，
 *   控件会占满「标签以外的全部空间」—— 容器越宽越空旷
 *   （用户截图里「输入框一路拉到 1000+px」就是这个）。
 *   这里给控件一个上限，宽度稳定在 240~320px，不随容器无限增长。
 */
@media screen and (min-width: 769px) and (max-width: 1200px) {
  .search-form {
    :deep(.el-form-item__content) {
      max-width: 320px;
    }
  }
}


/* ============================================================
 * ★ 条件折叠：更多筛选浮层
 * ============================================================ */
.search-form__collapse-icon {
  margin-left: 4px;
  transition: transform 0.2s ease;
}

.search-form__popover {
  padding: 12px 14px;
}

.search-form__popover-form {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 16px;
  row-gap: 10px;

  .el-form-item {
    margin-bottom: 0;
    display: flex;
    align-items: center;
  }

  .el-form-item.is-wide {
    grid-column: 1 / -1;
  }

  :deep(.el-form-item__label) {
    flex: 0 0 auto;
    justify-content: flex-end;
  }

  :deep(.el-form-item__content) {
    flex: 1;
    min-width: 0;
    margin-left: 0 !important;
  }

  :deep(.el-input),
  :deep(.el-select),
  :deep(.el-date-editor) {
    width: 100%;
  }
}

/* ============================================================
 * ★ 手机端：关键词 + 筛选按钮 + 已选条件标签
 *
 *   ★ 这里**不能**写成 `.search-form--phone { &__mobile-row { … } }` ——
 *     SCSS 的 `&__x` 是「拼到父选择器后面」，
 *     父选择器是 `search-form--phone`（修饰符），
 *     拼出来是 `.search-form--phone__mobile-row`，和模板里的类名对不上，
 *     结果整块样式一条都不生效（筛选按钮会变成没样式的原生按钮）。
 *     所以下面一律写成独立的顶层类名。
 * ============================================================ */
.search-form--phone {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* 关键词 + 筛选按钮：同一行 */
.search-form__mobile-row {
  display: flex;
  /*
   * ★ 底对齐（不是居中）：
   *   关键字那一格里是「标签在上 + 输入框在下」两层，
   *   居中排的话输入框会跟「查询 / 筛选」按钮错开半截。
   */
  align-items: flex-end;
  gap: 8px;
}

/*
 * ★ 关键字字段：标签在上、输入框在下
 *   （跟电脑档 el-form-item 的「标签 + 控件」一致）
 */
.search-form__keyword-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1 1 auto;
  min-width: 0;
}

.search-form__keyword-label {
  font-size: 13px;
  line-height: 1.2;
  color: var(--el-text-color-regular);
}

.search-form__keyword {
  /* 在竖排容器里占满宽度（不能用 flex:1 —— 那会把高度撑开） */
  flex: none;
  width: 100%;
  min-width: 0;
}

/* 查询按钮：手机上没有「查询」按钮就没法主动跑一次检索
   （虽然回车也能查，但按回车不是所有人都知道）
   ★ 视觉 36px、热区仍 44px：外层保持 44px，底色/描边画在 ::after 上 */
.search-form__query {
  position: relative;
  z-index: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 44px;
  padding: 0 16px;
  border: 0;
  border-radius: 12px;
  background: transparent;
  color: #ffffff;
  font-size: 15px;
  white-space: nowrap;
  cursor: pointer;

  &::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    top: 50%;
    height: 36px;
    transform: translateY(-50%);
    border-radius: 10px;
    background: var(--el-color-primary);
    z-index: -1;
    pointer-events: none;
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

/* 筛选按钮：可点范围 ≥44px，视觉高度 36px */
.search-form__filter {
  position: relative;
  z-index: 0;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 44px;
  padding: 0 14px;
  border: 1px solid transparent;
  border-radius: 12px;
  background: transparent;
  color: var(--erp-side-ink-strong);
  font-size: 15px;
  white-space: nowrap;
  cursor: pointer;

  &::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    top: 50%;
    height: 36px;
    transform: translateY(-50%);
    box-sizing: border-box;
    border: 1px solid rgba(38, 51, 84, 0.12);
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.82);
    z-index: -1;
    pointer-events: none;
  }

  &:active::after {
    background: rgba(var(--el-color-primary-rgb), 0.1);
  }
}

.search-form__filter-icon {
  width: 16px;
  height: 16px;
}

/* 已选条件数量角标 */
.search-form__filter-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 9px;
  background: var(--el-color-primary);
  color: #fff;
  font-size: 12px;
  line-height: 1;
}

/* 已选条件小标签（点一下就取消该条件） */
.search-form__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.search-form__chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  min-height: 32px;
  padding: 4px 10px;
  border: 1px solid rgba(var(--el-color-primary-rgb), 0.28);
  border-radius: 999px;
  background: rgba(var(--el-color-primary-rgb), 0.1);
  color: var(--el-color-primary);
  font-size: 13px;
  cursor: pointer;
}

.search-form__chip-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.search-form__chip-close {
  width: 12px;
  height: 12px;
  flex: 0 0 12px;
}
</style>

<!--
  ★ 底部筛选面板（.erp-sheet）的样式放在全局 src/styles/mobile.scss ——
    面板 Teleport 到 body，scoped 的 data-v 匹配不到。
-->

