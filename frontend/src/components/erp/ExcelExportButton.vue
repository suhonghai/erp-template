<template>
  <el-button
    :type="buttonType"
    :size="size"
    :icon="Download"
    class="motion-pressable excel-export-button"
    :class="{ 'motion-flash-success': justExported }"
    :disabled="disabled || !rows.length"
    :loading="exporting"
    @click="handleExport"
  >
    {{ text }}
  </el-button>
</template>

<script setup lang="ts">
/**
 * ★ ERP 导出按钮
 *   纯前端实现，把表格数据导出成文件：
 *   - format = 'xlsx'（默认）→ 用 exceljs 生成真正的 .xlsx（带列宽）；
 *   - format = 'csv'         → 沿用原来的 CSV 实现（带 UTF-8 BOM，Excel 打开不乱码）。
 *
 *   ★ 向后兼容：
 *   原有 props（columns / data / filename / text / type / size / disabled）语义保持不变。
 *   其中 `type` 原本是 el-button 的按钮类型（primary / default / …），
 *   现在额外兼容 'csv' / 'xlsx' 两个取值 —— 这两个值不是合法的按钮类型，
 *   所以不会与原有调用方冲突：传 type="primary" 仍然是主按钮，
 *   传 type="xlsx" 则表示导出 xlsx。
 *   想显式指定导出格式，用 `format` prop。
 */
import { computed, nextTick, onBeforeUnmount, ref, type PropType } from "vue";
import { Download } from "@element-plus/icons-vue";
import { ElMessage } from "element-plus";
import type { ButtonProps } from "element-plus";
import { exportToExcel, type ExcelColumn } from "@/utils/xlsx";

defineOptions({
  name: "ExcelExportButton",
});

/** el-button 的按钮类型 */
type ButtonType = NonNullable<ButtonProps["type"]>;

/**
 * 按钮类型 prop 的取值：
 *   除了 el-button 的按钮类型，还额外兼容 'csv' / 'xlsx' 两个导出格式值。
 */
type ExportButtonType = ButtonType | "csv" | "xlsx";

const props = defineProps({
  /** 列定义 [{ prop, label }]，与 CrudTable 的 columns 保持一致即可 */
  columns: {
    type: Array as PropType<ExcelColumn[]>,
    default: () => [],
  },
  /** 要导出的数据行 */
  data: {
    type: Array,
    default: () => [],
  },
  /** 文件名（不含扩展名） */
  filename: {
    type: String,
    default: "导出数据",
  },
  /** 按钮文案 */
  text: {
    type: String,
    default: "导出",
  },
  /**
   * 按钮类型（el-button 的 type）。
   * ★ 兼容 'csv' / 'xlsx'：这两个值会被当成「导出格式」，不再是按钮类型。
   */
  type: {
    type: String as PropType<ExportButtonType>,
    default: "default",
  },
  /** 导出格式：'xlsx'（默认）| 'csv' */
  format: {
    type: String,
    default: "xlsx",
  },
  /** xlsx 工作表名 */
  sheetName: {
    type: String,
    default: "数据",
  },
  /** 按钮尺寸 */
  size: {
    type: String as PropType<ButtonProps["size"]>,
    default: "default",
  },
  disabled: {
    type: Boolean,
    default: false,
  },
});

/** 导出过程中的 loading 态 */
const exporting = ref<boolean>(false);

/**
 * ★ 导出成功后的一次性「成功闪动」。
 *   动效只是补充反馈 —— 真正的反馈是 ElMessage 提示和下载动作本身，
 *   所以这里只闪 600ms，不做循环动画。
 */
const justExported = ref<boolean>(false);
let flashTimer: ReturnType<typeof setTimeout> | null = null;

const markExported = () => {
  // ★ 先摘掉 class，等 DOM 落盘后再挂上 —— 否则连续两次导出时
  //   class 名没变，CSS 动画不会重新播放。
  justExported.value = false;
  nextTick(() => {
    justExported.value = true;
  });
  if (flashTimer) clearTimeout(flashTimer);
  flashTimer = setTimeout(() => {
    justExported.value = false;
  }, 600);
};

/** 只导出带 prop 的列 */
const exportColumns = computed<ExcelColumn[]>(() =>
  (props.columns || []).filter((column) => column && column.prop)
);

const rows = computed<any[]>(() => (Array.isArray(props.data) ? props.data : []));

/**
 * type 传 'csv' / 'xlsx' 时表示导出格式，否则仍是按钮类型。
 */
const typeIsFormat = computed(() => props.type === "csv" || props.type === "xlsx");

/** 最终的导出格式 */
const exportFormat = computed<"csv" | "xlsx">(() => {
  if (typeIsFormat.value) return props.type as "csv" | "xlsx";
  return props.format === "csv" ? "csv" : "xlsx";
});

/** 最终的按钮类型（'csv' / 'xlsx' 不是合法按钮类型，统一按 default 处理） */
const buttonType = computed<ButtonType>(() => {
  const type = props.type;
  if (type === "csv" || type === "xlsx") return "default";
  return type;
});

/** 单个单元格取值：支持 column.formatter */
const cellValue = (column: ExcelColumn, row: any) => {
  const value = row ? row[column.prop] : "";
  if (typeof column.formatter === "function") {
    return column.formatter(row, value, column);
  }
  if (value === undefined || value === null) return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

/**
 * CSV 字段转义：含逗号/引号/换行时用双引号包起来。
 *
 * ★ 还要防 **CSV 公式注入**（OWASP CSV Injection）：
 *   值以 `=` `+` `-` `@` 开头时，Excel / LibreOffice 打开会**当成公式执行**。
 *   攻击者只要让某个字段的值是 `=cmd|' /c calc'!A1`，用户下载并打开文件
 *   就可能执行命令。所以这类值统一前置一个单引号（Excel 会当普通文本显示）。
 *
 *   注意：这个处理只对 CSV 生效 —— xlsx 走的是另一条分支（见 exportToExcel）。
 */
const escapeCell = (text: any) => {
  const str = text === undefined || text === null ? "" : String(text);
  // 公式注入防护：前置单引号，把公式降级成纯文本
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
};

const buildCsv = () => {
  const header = exportColumns.value
    .map((column) => escapeCell(column.label || column.prop))
    .join(",");
  const body = rows.value.map((row: any) =>
    exportColumns.value.map((column) => escapeCell(cellValue(column, row))).join(",")
  );
  // ﻿ 是 UTF-8 BOM，Excel 打开 CSV 不乱码
  return `﻿${[header, ...body].join("\r\n")}`;
};

const downloadCsvFile = (filename: string) => {
  const blob = new Blob([buildCsv()], { type: "text/csv;charset=utf-8;" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename}.csv`;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
};

const handleExport = async () => {
  if (!rows.value.length) return;
  // ★ 没有可导出的列时要拦下来并提示 ——
  //   xlsx 分支（exportToExcel）本来就会抛「没有可导出的列」，
  //   但 CSV 分支是自己拼的，会静默产出一个只有空表头行的垃圾文件。
  //   同一个输入两种格式行为不一致，这里统一成「都拦下来 + 都提示」。
  if (!exportColumns.value.length) {
    ElMessage.error("没有可导出的列（至少要有一列带 prop）");
    return;
  }
  // ★ 用**本地日期**而不是 UTC 日期 ——
  //   toISOString() 取的是 UTC，东八区凌晨 0~8 点导出会比当天早一天。
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  const name = `${props.filename}_${stamp}`;
  exporting.value = true;
  try {
    if (exportFormat.value === "csv") {
      downloadCsvFile(name);
      markExported();
      return;
    }
    await exportToExcel({
      filename: name,
      columns: exportColumns.value,
      data: rows.value,
      sheetName: props.sheetName,
    });
    markExported();
  } catch (error: any) {
    ElMessage.error(`导出失败：${error?.message || error}`);
  } finally {
    exporting.value = false;
  }
};

onBeforeUnmount(() => {
  if (flashTimer) {
    clearTimeout(flashTimer);
    flashTimer = null;
  }
});
</script>

<style lang="scss" scoped>
/*
 * ★ 导出按钮在窄屏工具栏里不能被压扁
 *   按钮宽度随文案变（「导出」/「导出全部」…），
 *   在 flex 容器里默认会被压缩、按钮文字还会折行（变成两行「导/出」）。
 *   这里锁定不收缩 + 文字不换行 —— 让外层容器去换行，而不是压按钮。
 */
.excel-export-button {
  flex-shrink: 0;
  white-space: nowrap;
}
</style>
