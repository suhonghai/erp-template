<template>
  <div class="file-upload">
    <el-upload
      v-model:file-list="fileList"
      :action="action"
      :limit="limit"
      :accept="accept"
      :disabled="disabled"
      :list-type="listType"
      :multiple="limit > 1"
      :with-credentials="true"
      :before-upload="beforeUpload"
      :on-success="handleSuccess"
      :on-remove="handleRemove"
      :on-exceed="handleExceed"
      :on-error="handleError"
    >
      <el-button v-if="listType === 'picture-card'" type="primary" plain class="motion-pressable">
        上传文件
      </el-button>
      <el-button v-else type="primary" plain :icon="Upload" class="motion-pressable">
        点击上传
      </el-button>
      <template v-if="tip" #tip>
        <div class="file-upload__tip">{{ tip }}</div>
      </template>
    </el-upload>
  </div>
</template>

<script setup lang="ts">
/**
 * ★ ERP 文件上传组件（基于 el-upload）
 *   action   —— 上传地址，如 "/v1/admin/files/upload"
 *   limit    —— 最多上传几个文件
 *   fileSize —— 单个文件大小上限（MB）
 *   value    —— 已上传文件的地址（字符串或字符串数组），v-model
 */
import { ref, watch, type PropType } from "vue";
import { Upload } from "@element-plus/icons-vue";
import { ElMessage } from "element-plus";

defineOptions({
  name: "FileUpload",
});

/**
 * el-upload 的列表类型。
 * ★ Element Plus 只认这三种：text / picture / picture-card
 *   （组件注释里写的 'picture-list' 并不是合法的 list-type）。
 */
type ListType = "text" | "picture" | "picture-card";

const props = defineProps({
  /** 上传地址 */
  action: {
    type: String,
    required: true,
  },
  /** 已上传文件地址（v-model） */
  value: {
    type: [String, Array],
    default: "",
  },
  /** 已上传文件地址（v-model 的另一种写法，二选一即可） */
  modelValue: {
    type: [String, Array],
    default: undefined,
  },
  /** 最多上传文件数 */
  limit: {
    type: Number,
    default: 1,
  },
  /** 单文件大小上限（MB） */
  fileSize: {
    type: Number,
    default: 10,
  },
  /** 允许的文件类型 */
  accept: {
    type: String,
    default: "",
  },
  /** 列表类型：text / picture / picture-card */
  listType: {
    type: String as PropType<ListType>,
    default: "text",
  },
  disabled: {
    type: Boolean,
    default: false,
  },
  /** 提示文案 */
  tip: {
    type: String,
    default: "",
  },
});

const emit = defineEmits(["update:value", "update:modelValue", "success", "remove"]);

const fileList = ref<any[]>([]);

/** 当前值（modelValue 优先） */
const innerValue = () =>
  props.modelValue !== undefined ? props.modelValue : props.value;

/** 把当前值统一成地址数组 */
const toUrlList = (value: any) => {
  if (!value) return [];
  const list = Array.isArray(value) ? value : [value];
  return list
    .map((item: any) => {
      if (item && typeof item === "object") return item.url || item.name || "";
      return item;
    })
    .filter(Boolean);
};

/** 用当前值刷新 el-upload 的文件列表 */
const syncFileList = (value: any) => {
  fileList.value = toUrlList(value).map((url: any, index: any) => ({
    name: url.split("/").pop() || `文件${index + 1}`,
    url,
    status: "success",
    uid: `erp-file-${index}-${url}`,
  }));
};

watch(() => innerValue(), syncFileList, { immediate: true, deep: true });

const emitValue = (value: any) => {
  emit("update:value", value);
  emit("update:modelValue", value);
};

/** 从各种可能的响应结构里取出文件地址 */
const extractUrl = (response: any) => {
  if (!response) return "";
  if (typeof response === "string") return response;
  const payload = response.data !== undefined ? response.data : response;
  if (typeof payload === "string") return payload;
  if (payload && typeof payload === "object") {
    if (payload.url) return payload.url;
    if (payload.fileUrl) return payload.fileUrl;
    if (payload.path) return payload.path;
    if (payload.data && typeof payload.data === "object") {
      return payload.data.url || payload.data.fileUrl || payload.data.path || "";
    }
  }
  return "";
};

/**
 * 文件类型是否被 accept 允许。
 *
 * ★ accept 只是给浏览器的**提示**（input[type=file] 的 accept 属性），
 *   用户仍可以「所有文件」绕过它 —— 所以组件内部必须自己再校验一次，
 *   否则一个 .exe 能直接传到后端。
 *
 * accept 的写法跟 input 一样，逗号分隔，支持：
 *   ·image/*   .pdf   .png,.jpg
 */
const isTypeAllowed = (file: any) => {
  const accept = (props.accept || "").trim();
  if (!accept) return true;
  const name = String(file?.name || "").toLowerCase();
  const type = String(file?.type || "").toLowerCase();
  return accept
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
    .some((rule) => {
      if (rule.startsWith(".")) {
        return name.endsWith(rule);
      }
      if (rule.endsWith("/*")) {
        return type.startsWith(rule.slice(0, -1));
      }
      return type === rule;
    });
};

const beforeUpload = (file: any) => {
  const limitMb = props.fileSize * 1024 * 1024;
  if (file.size > limitMb) {
    ElMessage.error(`文件大小不能超过 ${props.fileSize}MB`);
    return false;
  }
  if (!isTypeAllowed(file)) {
    ElMessage.error(`只允许上传 ${props.accept} 类型的文件`);
    return false;
  }
  return true;
};

const handleSuccess = (response: any, file: any) => {
  const url = extractUrl(response) || file.url || file.name;
  const current = toUrlList(innerValue());
  const next = props.limit <= 1 ? url : [...current, url];
  emitValue(next);
  emit("success", { response, file, url });
};

const handleRemove = (file: any) => {
  const current = toUrlList(innerValue());
  const next =
    props.limit <= 1
      ? ""
      : current.filter((url: any) => url !== (file.url || file.name));
  emitValue(next);
  emit("remove", file);
};

const handleExceed = () => {
  ElMessage.warning(`最多只能上传 ${props.limit} 个文件`);
};

const handleError = () => {
  ElMessage.error("文件上传失败");
};
</script>

<style lang="scss" scoped>
.file-upload__tip {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 20px;
  animation: motion-fade-in var(--motion-duration-base) var(--motion-ease-out) backwards;
}

/*
 * ★ 已上传文件项逐项进入（错峰 20ms）。
 *   el-upload 的文件项按 uid 复用 DOM —— 同一个文件不会重播动画，
 *   只有真正新增的文件才会浮现。
 */
.file-upload {
  :deep(.el-upload-list__item) {
    animation: motion-rise-in var(--motion-duration-base) var(--motion-ease-entrance) backwards;
  }

  @for $i from 1 through 6 {
    :deep(.el-upload-list__item:nth-child(#{$i})) {
      animation-delay: #{($i - 1) * 20}ms;
    }
  }
}
</style>
