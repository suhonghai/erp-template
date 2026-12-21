<template>
  <div class="rich-text-editor">
    <!-- ★ 工具栏要等 editor 实例（Editor 的 onCreated 回调）才有，v-if -->
    <Toolbar
      v-if="editor"
      class="rich-text-editor__toolbar"
      :editor="editor"
      :mode="mode"
      :default-config="toolbarConfig"
    />

    <!-- ★ Editor 必须**无条件渲染**：editor 实例是靠它的 onCreated 回调拿到的，
         如果这里也加 v-if="editor"，就变成「等实例才渲染、等渲染才有实例」的死锁。 -->
    <Editor
      class="rich-text-editor__body"
      :style="{ height: resolvedHeight }"
      :mode="mode"
      :default-config="editorConfig"
      @on-created="handleCreated"
      @on-change="handleChange"
      @on-blur="handleBlur"
      @on-focus="handleFocus"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * ★ ERP 富文本编辑器组件（基于 wangEditor v5）
 *
 *   ★ 三个必须知道的点：
 *     1. **服务端要做 XSS 二次过滤** —— 组件提交的是任意 HTML，前端不做清洗。
 *        服务端存储前应过滤 `<script>`、事件属性（on*）、`javascript:` 协议等。
 *     2. **图片上传要自己接** —— wangEditor 默认走它自己的上传逻辑，
 *        要改成后端附件接口，覆盖 `editorConfig.MENU_CONF['uploadImage']`。
 *     3. **不支持 .xls**（BIFF8 二进制格式）—— 底层是 exceljs，读不了；
 *        遇到 .xls 会明确报错，提示另存为 .xlsx 或 .csv。
 *
 *   用法：
 *     <RichTextEditor v-model="form.content" placeholder="请输入内容" />
 *     <RichTextEditor v-model="form.content" :toolbar="['bold', 'italic', 'uploadImage']" />
 *
 *   取值 / 赋值：
 *     - v-model 双向绑定的是 **HTML 字符串**
 *     - 也可以用 ref 调 defineExpose 暴露的方法：
 *         const editor = ref<InstanceType<typeof RichTextEditor> | null>(null)
 *         editor.value?.getHtml()      // 取 HTML
 *         editor.value?.setHtml('<p>x</p>')
 *         editor.value?.clear()
 *
 *   ★ 为什么自己再包一层，而不是直接用 wangEditor：
 *     1. 项目里的表单组件统一用 v-model（value / modelValue 双写），包一层能对齐
 *     2. 暴露 getHtml/setHtml/clear，业务代码不用碰 wangEditor 的内部 API
 *     3. wangEditor 的实例是 shallowRef —— 它是个有大量内部状态的对象，
 *        用普通 ref 会被 Vue 深度代理，既慢又可能出怪问题
 */
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { Editor, Toolbar, type EditorInstance } from "@wangeditor/editor-for-vue";
import "@wangeditor/editor/dist/css/style.css";

defineOptions({
  name: "RichTextEditor",
});

/** wangEditor 的编辑模式 */
type EditorMode = "default" | "simple";

const props = defineProps({
  /** 内容（HTML），v-model */
  modelValue: {
    type: String,
    default: "",
  },
  /** 内容（HTML），v-model 的另一种写法（跟项目里其它组件保持一致） */
  value: {
    type: String,
    default: undefined,
  },
  /** 占位提示 */
  placeholder: {
    type: String,
    default: "请输入内容",
  },
  /** 编辑区高度 */
  height: {
    type: [String, Number],
    default: 360,
  },
  /** 禁用（灰掉，不可编辑） */
  disabled: {
    type: Boolean,
    default: false,
  },
  /** 只读（可看可复制，不可编辑） */
  readonly: {
    type: Boolean,
    default: false,
  },
  /** 编辑模式 */
  mode: {
    type: String as () => EditorMode,
    default: "default",
  },
  /** 自定义工具栏按钮；不传则用 wangEditor 默认全量 */
  toolbar: {
    type: Array as () => string[],
    default: undefined,
  },
});

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
  (e: "update:value", value: string): void;
  (e: "change", value: string): void;
  (e: "blur", value: string): void;
  (e: "focus", value: string): void;
}>();

/** wangEditor 实例 —— 必须 shallowRef（★ 见文件头注释） */
const editor = shallowRef<EditorInstance | null>(null);
/** 内部 HTML 副本 */
const html = ref("");

const resolvedHeight = computed(() =>
  typeof props.height === "number" ? `${props.height}px` : props.height,
);

const toolbarConfig = computed(() => {
  if (!props.toolbar || props.toolbar.length === 0) {
    return {};
  }
  return { toolbarKeys: props.toolbar };
});

const editorConfig = computed(() => ({
  placeholder: props.placeholder,
  // ★ 关闭 xss 相关的自定义粘贴，自己在服务端做二次过滤
  MENU_CONF: {},
}));

/** 当前生效的内容：value 优先于 modelValue（兼容两种 v-model 写法） */
function currentValue(): string {
  return props.value !== undefined ? props.value : props.modelValue;
}

function handleCreated(instance: EditorInstance) {
  editor.value = instance;
  // 首次挂载把外部传入的内容灌进去
  if (currentValue()) {
    instance.setHtml(currentValue());
  }
  syncEditableState();
}

function handleChange() {
  const text = editor.value?.getHtml() ?? "";
  html.value = text;
  emit("update:modelValue", text);
  emit("update:value", text);
  emit("change", text);
}

function handleBlur() {
  const text = editor.value?.getHtml() ?? "";
  emit("blur", text);
}

function handleFocus() {
  const text = editor.value?.getHtml() ?? "";
  emit("focus", text);
}

/** 同步 disabled / readonly 到编辑器 */
function syncEditableState() {
  const instance = editor.value;
  if (!instance) {
    return;
  }
  if (props.disabled || props.readonly) {
    instance.disable();
  } else {
    instance.enable();
  }
}

// ★ 外部内容变化 → 同步到编辑器
watch(
  () => currentValue(),
  (next) => {
    const value = next ?? "";
    if (value === html.value) {
      return;
    }
    html.value = value;
    if (editor.value) {
      editor.value.setHtml(value);
    }
  },
);

watch(() => [props.disabled, props.readonly], syncEditableState);

onBeforeUnmount(() => {
  editor.value?.destroy();
  editor.value = null;
});

// ------------------------------------------------------------ 对外方法

/** 取当前 HTML */
function getHtml(): string {
  return editor.value?.getHtml() ?? html.value;
}

/** 设置 HTML */
function setHtml(value: string) {
  html.value = value;
  editor.value?.setHtml(value);
  emit("update:modelValue", value);
  emit("update:value", value);
}

/** 清空 */
function clear() {
  setHtml("");
}

defineExpose({
  getHtml,
  setHtml,
  clear,
});
</script>

<style scoped lang="scss">
.rich-text-editor {
  width: 100%;

  /*
   * ★ 工具栏是在 editor 实例就绪后才挂载的（v-if="editor"），
   *   所以它出现的那一刻就是一次「状态变化」—— 给一个淡入即可。
   */
  &__toolbar {
    border-bottom: 1px solid var(--el-border-color-lighter);
    animation: motion-fade-in var(--motion-duration-base) var(--motion-ease-out) backwards;
  }

  &__body {
    overflow-y: hidden;
    animation: motion-fade-in var(--motion-duration-base) var(--motion-ease-out) backwards;

    /* 聚焦时只改边框颜色，不做缩放/位移 —— 不产生任何布局抖动 */
    :deep(.w-e-text-container) {
      transition: border-color var(--motion-duration-fast) var(--motion-ease-standard);
    }
  }

  &__body:focus-within :deep(.w-e-text-container) {
    border-color: var(--el-color-primary);
  }
}
</style>
