<template>
  <el-button
    :type="type"
    :size="size"
    :icon="Download"
    :disabled="disabled || !rows.length"
    @click="handleExport"
  >
    {{ text }}
  </el-button>
</template>

<script setup lang="ts">
/**
 * ★ ERP 导出按钮
 *   纯前端实现：把表格数据拼成 CSV → Blob → a[download]。
 *   不引入任何 Excel 依赖（项目硬性要求：不许装新依赖）。
 *   CSV 带 UTF-8 BOM，Excel 直接打开不乱码。
 */
import { computed } from "vue";
import { Download } from "@element-plus/icons-vue";

defineOptions({
  name: "ExcelExportButton",
});

const props = defineProps({
  /** 列定义 [{ prop, label }]，与 CrudTable 的 columns 保持一致即可 */
  columns: {
    type: Array,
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
  /** 按钮类型 */
  type: {
    type: String,
    default: "default",
  },
  /** 按钮尺寸 */
  size: {
    type: String,
    default: "default",
  },
  disabled: {
    type: Boolean,
    default: false,
  },
});

/** 只导出带 prop 的列 */
const exportColumns = computed(() =>
  props.columns.filter((column: any) => column && column.prop)
);

const rows = computed(() => (Array.isArray(props.data) ? props.data : []));

/** 单个单元格取值：支持 column.formatter */
const cellValue = (column: any, row: any) => {
  const value = row ? row[column.prop] : "";
  if (typeof column.formatter === "function") {
    return column.formatter(row, value, column);
  }
  if (value === undefined || value === null) return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

/** CSV 字段转义：含逗号/引号/换行时用双引号包起来 */
const escapeCell = (text: any) => {
  const str = text === undefined || text === null ? "" : String(text);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const buildCsv = () => {
  const header = exportColumns.value
    .map((column: any) => escapeCell(column.label || column.prop))
    .join(",");
  const body = rows.value.map((row: any) =>
    exportColumns.value.map((column: any) => escapeCell(cellValue(column, row))).join(",")
  );
  // ﻿ 是 UTF-8 BOM，Excel 打开 CSV 不乱码
  return `﻿${[header, ...body].join("\r\n")}`;
};

const handleExport = () => {
  if (!rows.value.length) return;
  const blob = new Blob([buildCsv()], { type: "text/csv;charset=utf-8;" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `${props.filename}_${stamp}.csv`;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
};
</script>
