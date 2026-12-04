<template>
  <div class="collapse-code">
    <el-button link type="primary" @click="visible = !visible">
      {{ visible ? "收起代码" : "查看代码" }}
    </el-button>
    <el-button v-if="visible" link type="primary" @click="copy">复制</el-button>
    <pre v-if="visible" class="collapse-code__block"><code>{{ code }}</code></pre>
  </div>
</template>

<script setup lang="ts">
/**
 * 示例页专用：折叠展示代码 + 一键复制。
 * 业务页面用不到它，放在 views/components 下避免污染通用组件目录。
 */
import { ref } from "vue";
import { ElMessage } from "element-plus";

defineOptions({
  name: "CollapseCode",
});

const props = defineProps({
  code: {
    type: String,
    default: "",
  },
});

const visible = ref(false);

const copy = async () => {
  try {
    await navigator.clipboard.writeText(props.code);
    ElMessage.success("已复制到剪贴板");
  } catch {
    // 非 HTTPS / 旧浏览器下 clipboard 不可用，退回 textarea 方案
    const textarea = document.createElement("textarea");
    textarea.value = props.code;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    document.body.removeChild(textarea);
    ElMessage.success("已复制到剪贴板");
  }
};
</script>

<style lang="scss" scoped>
.collapse-code {
  margin-top: 12px;

  &__block {
    margin: 10px 0 0;
    padding: 14px 16px;
    border-radius: 6px;
    background: var(--el-fill-color-light);
    color: var(--el-text-color-primary);
    font-size: 12px;
    line-height: 1.7;
    overflow-x: auto;
    white-space: pre;
  }
}
</style>
