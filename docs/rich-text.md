# 富文本编辑器组件

> `frontend/src/components/erp/RichTextEditor.vue` —— 基于 **wangEditor v5**（`@wangeditor/editor` + `@wangeditor/editor-for-vue`）。

---

## 基本用法

```vue
<script setup lang="ts">
import { ref } from "vue";
import RichTextEditor from "@/components/erp/RichTextEditor.vue";

const form = ref({ content: "" });
</script>

<template>
  <el-form-item label="内容">
    <RichTextEditor v-model="form.content" placeholder="请输入内容" />
  </el-form-item>
</template>
```

`v-model` 双向绑定的就是 **HTML 字符串**。

---

## Props

| prop | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `modelValue` | `string` | `""` | 内容（HTML），v-model |
| `value` | `string` | `undefined` | 内容（HTML），v-model 的另一种写法（与项目其它组件一致），**优先于 `modelValue`** |
| `placeholder` | `string` | `"请输入内容"` | 占位提示 |
| `height` | `string \| number` | `360` | 编辑区高度；数字按 px 处理 |
| `disabled` | `boolean` | `false` | 禁用（灰掉，不可编辑） |
| `readonly` | `boolean` | `false` | 只读（可看可复制，不可编辑） |
| `mode` | `"default" \| "simple"` | `"default"` | wangEditor 编辑模式 |
| `toolbar` | `string[]` | `undefined` | 自定义工具栏按钮；不传用全量 |

## Events

| event | 参数 | 说明 |
|---|---|---|
| `update:modelValue` | `string` | 内容变化（HTML） |
| `update:value` | `string` | 同上（兼容 `value` 写法） |
| `change` | `string` | 内容变化 |
| `blur` | `string` | 失焦 |
| `focus` | `string` | 聚焦 |

---

## 暴露的方法

```vue
<script setup lang="ts">
import { ref } from "vue";
import RichTextEditor from "@/components/erp/RichTextEditor.vue";

const editorRef = ref<InstanceType<typeof RichTextEditor> | null>(null);

function readContent() {
  return editorRef.value?.getHtml(); // 取当前 HTML
}
function writeContent(html: string) {
  editorRef.value?.setHtml(html); // 设置 HTML
}
function clearContent() {
  editorRef.value?.clear(); // 清空
}
</script>

<template>
  <RichTextEditor ref="editorRef" />
</template>
```

| 方法 | 说明 |
|---|---|
| `getHtml()` | 取当前 HTML |
| `setHtml(html)` | 设置 HTML（同时会 emit `update:modelValue`） |
| `clear()` | 清空内容 |

---

## 自定义工具栏

只保留需要的按钮：

```vue
<RichTextEditor
  v-model="form.content"
  :toolbar="['bold', 'italic', 'underline', 'uploadImage', 'undo', 'redo']"
/>
```

按钮名见 wangEditor 官方文档（`toolbarKeys`）。

---

## 两个要注意的地方

1. **服务端要做二次过滤。**
   富文本提交的是任意 HTML，前端组件不做 XSS 清洗。
   服务端存储前应过滤 `<script>`、事件属性（`on*`）、`javascript:` 协议等。

2. **图片上传要自己接。**
   `uploadImage` 按钮默认走 wangEditor 自己的图片上传逻辑，
   接后端附件接口时用 `editorConfig.MENU_CONF['uploadImage']` 覆盖上传地址，
   或改用 `FileUpload` 组件单独上传后插入图片。

---

## 测试

```bash
cd frontend
pnpm test src/components/erp/RichTextEditor.test.ts
```

⚠️ wangEditor 在 jsdom 里挂不起来（依赖 `getSelection` / `Range` 等浏览器 API），
所以测试里 `vi.mock` 掉了 `@wangeditor/editor-for-vue`，
**测的是我们自己的封装逻辑**（v-model 同步、disabled/readonly 传递、对外方法），
不是 wangEditor 本身的行为。
