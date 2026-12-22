<!--
  ★ 手机端「操作面板」（底部弹出）
  ────────────────────────────────────────────
  手机上把一行的多个操作收进一个「···」按钮，点开就是这张底部面板：
    · 按钮占满一整行，高度 ≥44px，手指点得准
    · 面板是 fixed 层，不会被列表内容「压住」
    · 点遮罩 / 右上角关闭按钮都能关

  为什么不用 el-dropdown：
    下拉浮层是浮在列表上方的，展开时会盖住下一张卡片的文字 ——
    在窄屏上很难看清菜单到底覆盖了什么，底部面板更稳。

  用法：
    <mobile-action-sheet v-model="open" title="更多操作" :actions="actions" @select="onSelect" />
-->
<template>
  <Teleport to="body">
    <Transition name="erp-sheet-fade">
      <div v-if="modelValue" class="erp-sheet">
        <div class="erp-sheet__mask" @click="close" />
        <div class="erp-sheet__panel" role="dialog" aria-label="操作面板">
          <div class="erp-sheet__head">
            <span class="erp-sheet__title">{{ title }}</span>
            <button
              type="button"
              class="erp-sheet__close"
              aria-label="关闭"
              @click="close"
            >
              <Close />
            </button>
          </div>

          <div class="erp-sheet__body phone-sheet">
            <slot>
              <div v-if="actions.length" class="phone-sheet__list">
                <button
                  v-for="action in actions"
                  :key="action.key"
                  type="button"
                  class="phone-sheet__item"
                  :class="{ 'is-active': action.active, 'is-danger': action.danger }"
                  @click="handleSelect(action)"
                >
                  <el-icon
                    v-if="action.icon && ICONS[action.icon]"
                    class="phone-sheet__icon"
                  >
                    <component :is="ICONS[action.icon]" />
                  </el-icon>
                  <span class="phone-sheet__label">{{ action.label }}</span>
                  <Check v-if="action.active" class="phone-sheet__check" />
                </button>
              </div>
              <p v-if="!actions.length" class="phone-sheet__empty">
                暂无可执行的操作
              </p>
            </slot>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script lang="ts">
/** 面板里的一项操作 */
export interface PhoneAction {
  /** 唯一标识，回调时原样返回 */
  key: string;
  /** 显示文案 */
  label: string;
  /** 危险操作（删除等）用红色 */
  danger?: boolean;
  /** 当前选中（筛选类面板用） */
  active?: boolean;
  /** 左侧图标（Element Plus 图标组件名，如 Plus / Edit / Delete） */
  icon?: string;
}
</script>

<script setup lang="ts">
/**
 * ★ 手机端操作面板（底部弹出）
 *   纯展示组件：内容由父页面通过 actions / 默认插槽给出。
 */
import type { PropType } from "vue";
import {
  Check,
  Close,
  Plus,
  Edit,
  Delete,
  Document,
  Key,
  View,
  SwitchButton,
} from "@element-plus/icons-vue";

defineOptions({
  name: "MobileActionSheet",
});

/**
 * ★ 可选图标白名单
 *   父组件只传图标名（如 "Plus"），实际组件在这里解析 ——
 *   Element Plus 的图标包不会被 app.use(ElementPlus) 全局注册，
 *   直接用 <component :is="'Plus'"> 会解析失败。
 */
const ICONS: Record<string, any> = {
  Plus,
  Edit,
  Delete,
  Document,
  Key,
  View,
  SwitchButton,
};

/**
 * ★ PhoneAction 定义在上面的普通 <script> 块里 ——
 *   同一个 SFC 的两个 script 块在同一个模块作用域，所以这里直接能用。
 */
defineProps({
  /** 是否展开 */
  modelValue: {
    type: Boolean,
    default: false,
  },
  /** 面板标题 */
  title: {
    type: String,
    default: "操作",
  },
  /** 操作项（不给就用默认插槽自己塞内容） */
  actions: {
    type: Array as PropType<PhoneAction[]>,
    default: () => [],
  },
});

const emit = defineEmits(["update:modelValue", "select"]);

const close = () => emit("update:modelValue", false);

const handleSelect = (action: PhoneAction) => emit("select", action.key);
</script>

<style lang="scss" scoped>
/*
 * ★ 面板里的操作项
 *   （面板 Teleport 到 body，但作用域样式靠的是元素上的 data-v 属性，
 *     组件内容照样带得上，所以这里的样式对弹出的面板有效。）
 *
 * ★ 为什么用「一个圆角列表 + 行分隔线」
 *   每一条都做成独立的带边框圆角盒（像三个空输入框）的话，
 *   文字短、右侧大片留白，整个面板显得又空又散。
 *   整组操作收进一个圆角框，行与行之间用一条 hairline 分隔，
 *   加上左侧图标，视觉重心落在文字和图标上，右侧的空就自然了。
 */
.phone-sheet {
  /* 盖掉 .erp-sheet__body 的 16px 横向内边距，列表贴着面板边缘 */
  padding: 12px !important;

  /*
   * ★ 操作项跟 .erp-popover 的下拉项同一套视觉语言：
   *   不再是一块写死的白底列表 + 分隔线，而是直接落在毛玻璃面板上的
   *   内缩圆角胶囊 —— 底色 / 描边 / 悬停淡染全部走主题令牌，
   *   切主题（柔光靛蓝 / 绿荫草场 / 荣耀典藏）时自动跟着变。
   */
  &__list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
  }

  &__item {
    position: relative;
    display: flex;
    align-items: center;
    /* ★ 整组（图标+文字）居中：
     *   文字若左对齐，四个字后面就是一大片空白，
     *   面板看起来右边空荡荡的。居中之后左右对称，就不空了。 */
    justify-content: center;
    gap: 8px;
    width: 100%;
    /* 44px：视觉比原来的 52px 紧凑，又仍是手指可点下限 */
    min-height: 44px;
    padding: 0 40px;
    margin: 0;
    border-radius: var(--erp-popover-item-radius, 10px);
    /* 常态：跟页面玻璃卡片同款 —— 半透明白底 + 主题辉光 + 细描边 */
    border: 1px solid var(--erp-popover-border);
    background-color: var(--erp-glass-card-bg);
    background-image: radial-gradient(
      120% 180% at 0% 0%,
      var(--erp-card-glow),
      transparent 60%
    );
    box-shadow: inset 0 1px 0 var(--erp-glass-card-edge);
    color: var(--erp-popover-ink, var(--el-text-color-primary));
    font-size: 15px;
    text-align: center;
    cursor: pointer;
    transition: background-color 0.2s ease, border-color 0.2s ease,
      color 0.2s ease;

    &:hover,
    &:active {
      border-color: var(--el-color-primary-light-5);
      background-color: var(--erp-popover-item-hover, rgba(var(--el-color-primary-rgb), 0.16));
      background-image: none;
      color: var(--erp-popover-ink-strong, var(--el-text-color-primary));
    }

    &.is-danger {
      color: var(--erp-popover-danger, var(--el-color-danger));

      &:hover,
      &:active {
        border-color: rgba(212, 58, 58, 0.3);
        background-color: rgba(212, 58, 58, 0.12);
        background-image: none;
        color: var(--erp-popover-danger, var(--el-color-danger));
      }
    }

    &.is-active {
      border-color: var(--el-color-primary-light-5);
      background-color: var(--erp-popover-item-selected, rgba(var(--el-color-primary-rgb), 0.24));
      background-image: none;
      color: var(--erp-popover-ink-strong, var(--el-text-color-primary));
      font-weight: 600;
    }
  }

  &__icon {
    flex: 0 0 auto;
    width: 16px;
    height: 16px;
    font-size: 16px;
    color: var(--el-text-color-secondary);
  }

  &__item.is-danger &__icon {
    color: var(--erp-popover-danger, var(--el-color-danger));
  }

  &__label {
    flex: 0 1 auto;
    min-width: 0;
    word-break: break-word;
  }

  /* 选中标记钉在右侧，不参与居中排版 */
  &__check {
    position: absolute;
    right: 14px;
    top: 50%;
    margin-top: -9px;
    width: 18px;
    height: 18px;
    color: var(--el-color-primary);
  }

  &__empty {
    margin: 0;
    padding: 12px 0 16px;
    color: var(--el-text-color-secondary);
    font-size: 14px;
    text-align: center;
  }
}
</style>
