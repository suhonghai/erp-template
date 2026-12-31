<template>
  <div class="erp-icon-picker">
    <GlassPopover
      ref="popoverRef"
      placement="bottom-start"
      :width="panelWidth"
      :offset="6"
      :disabled="disabled"
      @open="onOpen"
      @close="onClose"
    >
      <template #trigger>
        <!--
          ★ 触发器做成「长得像 el-input」的选择框：
            宽度撑满表单项、可清空、点击展开图标面板。
            GlassPopover 的点击判定挂在 .gp-anchor 上，这里用 @click.stop
            让「清空」按钮不触发面板开关。
        -->
        <div
          class="erp-icon-picker__trigger"
          :class="{
            'is-empty': !modelValue,
            'is-disabled': disabled,
            'is-open': opened,
          }"
          role="button"
          tabindex="0"
          :aria-expanded="opened"
          :aria-disabled="disabled"
          :title="triggerTitle"
          @keydown.enter.prevent="togglePanel"
          @keydown.space.prevent="togglePanel"
        >
          <el-icon v-if="modelValue" class="erp-icon-picker__preview">
            <component :is="currentIconComponent" />
          </el-icon>
          <span v-if="modelValue" class="erp-icon-picker__label">
            {{ currentLabel }}
          </span>
          <span v-if="modelValue" class="erp-icon-picker__name">
            {{ modelValue }}
          </span>
          <span v-else class="erp-icon-picker__placeholder">
            {{ placeholder }}
          </span>
          <span class="erp-icon-picker__actions">
            <el-icon
              v-if="showClear"
              class="erp-icon-picker__clear"
              title="清空图标"
              @click.stop="clear"
            >
              <CircleClose />
            </el-icon>
            <el-icon class="erp-icon-picker__caret">
              <ArrowDown />
            </el-icon>
          </span>
        </div>
      </template>

      <div class="erp-icon-picker__panel">
        <div class="erp-icon-picker__search">
          <el-input
            ref="searchRef"
            v-model="keyword"
            placeholder="搜索图标（中文名或英文名，如 用户 / user）"
            clearable
            :prefix-icon="Search"
          />
        </div>

        <div v-if="filteredOptions.length" class="erp-icon-picker__grid">
          <button
            v-for="item in filteredOptions"
            :key="item.name"
            type="button"
            class="erp-icon-picker__item"
            :class="{ 'is-active': item.name === modelValue }"
            :title="`${item.label}（${item.name}）`"
            :data-icon-name="item.name"
            @click="select(item.name)"
          >
            <el-icon class="erp-icon-picker__item-icon">
              <component :is="item.component" />
            </el-icon>
            <span class="erp-icon-picker__item-label">{{ item.label }}</span>
          </button>
        </div>
        <div v-else class="erp-icon-picker__empty">
          没有匹配「{{ keyword }}」的图标
        </div>

        <div class="erp-icon-picker__footer">
          <span>共 {{ ICON_OPTIONS.length }} 个内置图标</span>
          <span v-if="modelValue">当前：{{ modelValue }}</span>
        </div>
      </div>
    </GlassPopover>
  </div>
</template>

<script setup lang="ts">
/**
 * ★ ERP 图标选择器
 *
 *   为什么要有这个组件：
 *     菜单的图标字段原来是个纯文本输入框，占位符写着「如 cog」——
 *     用户既不知道系统里到底有哪些图标能选，也看不到选中的是哪一个；
 *     填错名字（比如 "settings"）页面上就会静默显示成默认图标，没有任何反馈。
 *     这里把「可选图标清单」直接摆出来：带预览、带中文名、可搜索、可键盘打开。
 *
 *   存库的值仍然是 utils/icons.ts 里 iconMap 的 key（如 cog / user-xxx），
 *   与后端 sys_menu.icon 字段完全兼容 —— 只是输入方式从「背名字」变成「点选」。
 *
 *   用法：
 *     <erp-icon-picker v-model="form.icon" />
 */
import { computed, nextTick, ref, type Component } from "vue";
import * as ElementPlusIcons from "@element-plus/icons-vue";
import { ArrowDown, CircleClose, Search } from "@element-plus/icons-vue";
import GlassPopover from "@/components/GlassPopover.vue";
import { ICON_OPTIONS, faToElIcon } from "@/utils/icons";

defineOptions({
  name: "ErpIconPicker",
});

const props = withDefaults(
  defineProps<{
    /** 图标名（iconMap 的 key，如 cog） */
    modelValue?: string;
    /** 未选择时的占位文案 */
    placeholder?: string;
    disabled?: boolean;
    /** 是否允许清空 */
    clearable?: boolean;
  }>(),
  {
    modelValue: "",
    placeholder: "点击选择图标",
    disabled: false,
    clearable: true,
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
  (e: "change", value: string): void;
}>();

const popoverRef = ref<{ open: () => void; close: () => void; toggle: () => void } | null>(null);
const searchRef = ref<{ focus: () => void } | null>(null);
const opened = ref(false);
const keyword = ref("");
/** 面板宽度：桌面 440（一行放 5 格），窄屏下收窄到视口内（手机上不至于被裁掉） */
const panelWidth = ref(440);

/** 当前值对应的可选项（值不在清单里 —— 比如历史数据 —— 时为空） */
const currentOption = computed(
  () => ICON_OPTIONS.find((item) => item.name === props.modelValue) || null
);
/** 中文名：清单里没有就留空，只显示存库名 */
const currentLabel = computed(() => currentOption.value?.label || "");
/**
 * 预览图标：清单里没有的历史值也要能画出图标（走 faToElIcon 的兜底），
 * 不能因为「不在清单里」就空白。
 *
 * ★ 这里直接解析成组件对象，而不是把图标名交给全局注册：
 *   组件测试里没跑 plugins/index.ts（那里才全局注册 EP 图标），
 *   传字符串会导致 <component :is="'User'"> 解析不到、页面空白。
 */
const resolveIcon = (name: string): Component =>
  ((ElementPlusIcons as Record<string, Component>)[name] ||
    ElementPlusIcons.More) as Component;

const currentIconComponent = computed(() =>
  resolveIcon(faToElIcon(props.modelValue || ""))
);
const triggerTitle = computed(() =>
  props.modelValue
    ? `${currentLabel.value ? currentLabel.value + " " : ""}(${props.modelValue})`
    : props.placeholder
);
const showClear = computed(
  () => props.clearable && !props.disabled && !!props.modelValue
);

/** 把 elIcon 名字解析成真实组件（渲染用） */
const pickerOptions = ICON_OPTIONS.map((item) => ({
  ...item,
  component: resolveIcon(item.elIcon),
}));

/**
 * 关键字过滤：
 *  · 正向：中文名 / 英文名包含关键字（搜「订单」→ 订单；搜 ord → order）
 *  · 反向：关键字包含了整个中文名（搜「商品列表」→ 也要命中「商品」，
 *          因为用户是按菜单名来搜的，菜单名常比图标名长）
 *  · 大小写不敏感
 */
const filteredOptions = computed(() => {
  const word = keyword.value.trim().toLowerCase();
  if (!word) return pickerOptions;
  return pickerOptions.filter((item) => {
    const label = item.label.toLowerCase();
    return (
      item.name.toLowerCase().includes(word) ||
      label.includes(word) ||
      (label.length >= 2 && word.includes(label))
    );
  });
});

const onOpen = () => {
  opened.value = true;
  keyword.value = "";
  panelWidth.value = Math.max(260, Math.min(440, window.innerWidth - 24));
  // 打开就把光标放进搜索框 —— 同时不会让浏览器把面板滚回顶部
  nextTick(() => searchRef.value?.focus?.());
};

const onClose = () => {
  opened.value = false;
};

const togglePanel = () => {
  if (props.disabled) return;
  popoverRef.value?.toggle();
};

const select = (name: string) => {
  emit("update:modelValue", name);
  emit("change", name);
  popoverRef.value?.close();
};

const clear = () => {
  emit("update:modelValue", "");
  emit("change", "");
};
</script>

<style lang="scss" scoped>
.erp-icon-picker {
  width: 100%;

  /* GlassPopover 的锚点是 inline-flex —— 这里要撑满整行才能对齐其它输入框 */
  :deep(.gp-anchor) {
    display: flex;
    width: 100%;
  }
}

/* ------------------------------------------------------------ 触发器 */
.erp-icon-picker__trigger {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1 1 auto;
  min-width: 0;
  height: var(--el-input-height, 32px);
  padding: 0 11px;
  box-sizing: border-box;
  border-radius: var(--el-border-radius-base);
  border: 1px solid var(--el-border-color);
  background-color: var(--el-fill-color-blank);
  color: var(--el-text-color-regular);
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
  outline: none;
  transition:
    border-color 0.16s ease,
    box-shadow 0.16s ease;

  &:hover:not(.is-disabled) {
    border-color: var(--el-border-color-hover);
  }

  &:focus-visible,
  &.is-open {
    border-color: var(--el-color-primary);
    box-shadow: 0 0 0 1px var(--el-color-primary) inset;
  }

  &.is-empty {
    color: var(--el-text-color-placeholder);
  }

  &.is-disabled {
    cursor: not-allowed;
    opacity: 0.6;
    background-color: var(--el-disabled-bg-color);
  }
}

.erp-icon-picker__preview {
  flex: none;
  font-size: 16px;
  color: var(--el-color-primary);
}

.erp-icon-picker__label {
  flex: none;
  line-height: 1.5;
  color: var(--el-text-color-primary);
}

.erp-icon-picker__name {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  /* line-height 不能跟着父级的 1 —— 中文/英文字形会被裁掉下巴（手机检查会报「文字被截断」） */
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.erp-icon-picker__placeholder {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.erp-icon-picker__actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex: none;
  margin-left: auto;
}

.erp-icon-picker__clear {
  font-size: 15px;
  color: var(--el-text-color-secondary);
  border-radius: 50%;

  &:hover {
    color: var(--el-color-danger);
  }
}

.erp-icon-picker__caret {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  transition: transform 0.18s ease;

  .erp-icon-picker__trigger.is-open & {
    transform: rotate(180deg);
  }
}

/* ------------------------------------------------------------ 浮层面板 */
.erp-icon-picker__panel {
  display: flex;
  flex-direction: column;
  width: 100%;
}

.erp-icon-picker__search {
  padding: 10px 10px 8px;
}

.erp-icon-picker__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(72px, 1fr));
  gap: 4px;
  padding: 5px;
  max-height: 340px;
  overflow-y: auto;
  scrollbar-width: thin;
}

.erp-icon-picker__item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 64px;
  padding: 6px 2px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: transparent;
  color: var(--el-text-color-regular);
  font: inherit;
  cursor: pointer;
  transition:
    background-color 0.16s ease,
    border-color 0.16s ease,
    color 0.16s ease;

  &:hover {
    background-color: var(--erp-glass-tint-soft, rgba(64, 158, 255, 0.16));
    border-color: var(--el-color-primary-light-7);
  }

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 1px;
  }

  &.is-active {
    border-color: var(--el-color-primary);
    background-color: var(--erp-glass-tint-soft, rgba(64, 158, 255, 0.16));
    color: var(--el-color-primary);
  }
}

.erp-icon-picker__item-icon {
  font-size: 22px;
}

.erp-icon-picker__item-label {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  line-height: 1.2;
}

.erp-icon-picker__empty {
  padding: 28px 12px;
  text-align: center;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.erp-icon-picker__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  border-top: 1px solid var(--el-border-color-lighter);
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

/*
 * 手机 / 平板（≤1023px）：
 *   · 触发器高度提到 44px（手机检查的硬指标：能点的地方不能小于 44×44）；
 *   · 字号 16px（iOS 焦点在输入框上不会自动放大页面）；
 *   · 候选格子再放大一档，手指好点。
 */
@media (max-width: 1023px) {
  .erp-icon-picker__trigger {
    height: 44px;
    font-size: 16px;
  }

  .erp-icon-picker__item {
    min-height: 72px;
  }
}
</style>
