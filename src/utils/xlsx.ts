/**
 * ★ ERP Excel 工具层
 *
 *   基于 SheetJS（`xlsx` 社区版）实现 .xlsx 的**读写**：
 *   - exportToExcel      —— 二维数据 → .xlsx 文件 → 触发浏览器下载
 *   - parseExcelFile     —— 用户选择的 .xlsx/.xls/.csv → 二维数组（第一行是表头）
 *   - rowsToObjects      —— 二维数组 + 表头 → 对象数组
 *   - downloadImportTemplate —— 生成带表头 + 示例行的导入模板
 *
 *   约定：
 *   - 依赖只有 `xlsx` 一个，没有引入其它库；
 *   - 所有导出都是**纯前端**，不经过后端；
 *   - 文件名统一在这里补扩展名，调用方只给基名。
 */
/**
 * ★ xlsx 库是动态加载的
 *   SheetJS 体积不小（打包后 ~300KB），而 ExcelExportButton 被十几个页面引用；
 *   静态 import 会把它塞进公共 chunk，让每个页面的首屏都变重。
 *   这里改成「用户真的点了导出/导入时才去加载」，首屏不受影响。
 */
type XLSXModule = typeof import("xlsx");
let xlsxPromise: Promise<XLSXModule> | null = null;
const loadXlsx = (): Promise<XLSXModule> => {
  if (!xlsxPromise) {
    xlsxPromise = import("xlsx");
  }
  return xlsxPromise;
};

/** 导出列定义（与 CrudTable 的 columns 兼容，额外支持 formatter） */
export interface ExcelColumn {
  /** 字段名 */
  prop: string;
  /** 表头文案 */
  label: string;
  /** 自定义取值（CrudTable 同款签名） */
  formatter?: (row: any, value: any, column: any) => any;
  [key: string]: any;
}

/** 导入列定义 */
export interface ExcelImportColumn {
  /** 目标字段名 */
  prop: string;
  /** 目标字段中文名 */
  label: string;
  /** 是否必填 */
  required?: boolean;
  /** 字段类型：string/int/long/decimal/date/datetime/bool/enum */
  type?: string;
  /** 模板示例值 */
  example?: string;
  [key: string]: any;
}

/** Excel 单元格不区分空串与 null，这里统一转成字符串 */
const toText = (value: any): string => {
  if (value === undefined || value === null) return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

/** 触发浏览器下载 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}

/** 把二维数组存成 CSV（带 UTF-8 BOM，Excel 直接打开不乱码） */
export function downloadCsv(filename: string, rows: string[][]): void {
  const escapeCell = (text: any) => {
    const str = text === undefined || text === null ? "" : String(text);
    return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const content = rows
    .map((row) => row.map((cell) => escapeCell(cell)).join(","))
    .join("\r\n");
  const blob = new Blob([`﻿${content}`], { type: "text/csv;charset=utf-8;" });
  downloadBlob(blob, filename.endsWith(".csv") ? filename : `${filename}.csv`);
}

/** 单个单元格取值：支持 column.formatter */
const cellValue = (column: ExcelColumn, row: any, index: number): any => {
  const raw = row ? row[column.prop] : "";
  if (typeof column.formatter === "function") {
    return column.formatter(row, raw, column);
  }
  if (raw === undefined || raw === null) return "";
  return raw;
};

/** 按列宽估算（中文按 2 个字符宽） */
const guessWidth = (text: string): number => {
  let width = 0;
  for (const char of text) {
    width += char.charCodeAt(0) > 255 ? 2 : 1;
  }
  return Math.min(40, Math.max(10, width + 4));
};

/**
 * @description 把二维数组导出成 .xlsx 文件并触发下载
 * @param {Object} options
 * @param {String} options.filename 文件名（不含扩展名，内部补 .xlsx）
 * @param {Array} options.columns 列定义 [{ prop, label }]
 * @param {Array} options.data 数据行
 * @param {String} [options.sheetName] 工作表名，默认「数据」
 */
export async function exportToExcel(options: {
  filename: string;
  columns: ExcelColumn[];
  data: Array<Record<string, any>>;
  sheetName?: string;
}): Promise<void> {
  const { filename, columns, data, sheetName } = options;
  const exportColumns = (columns || []).filter((column) => column && column.prop);
  if (!exportColumns.length) {
    throw new Error("没有可导出的列");
  }
  const rows = Array.isArray(data) ? data : [];
  const headers = exportColumns.map((column) => column.label || column.prop);
  const body = rows.map((row, index) =>
    exportColumns.map((column) => cellValue(column, row, index))
  );

  const XLSX = await loadXlsx();
  const sheet = XLSX.utils.aoa_to_sheet([headers, ...body]);
  // 列宽：取表头与前若干行内容的较大值
  sheet["!cols"] = headers.map((header, columnIndex) => {
    let width = guessWidth(header);
    body.slice(0, 50).forEach((row) => {
      width = Math.max(width, guessWidth(toText(row[columnIndex])));
    });
    return { wch: width };
  });

  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, sheetName || "数据");
  const output = XLSX.write(book, { bookType: "xlsx", type: "array" });
  const blob = new Blob([output], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  downloadBlob(blob, filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`);
}

/**
 * @description 解析用户选择的 .xlsx/.xls/.csv 文件 → 二维数组
 *   返回值第一行是表头，后续是数据行；所有单元格统一转成字符串。
 * @param {File} file 浏览器 File 对象
 * @returns {Promise<string[][]>} 二维字符串数组
 */
export async function parseExcelFile(file: File): Promise<string[][]> {
  const XLSX = await loadXlsx();
  const name = (file && file.name) || "";
  const isCsv = /\.csv$/i.test(name);
  let workbook: any;
  if (isCsv) {
    // CSV 按文本读（SheetJS 能识别分隔符），避免中文乱码
    const text = await file.text();
    workbook = XLSX.read(text, { type: "string" });
  } else {
    const buffer = await file.arrayBuffer();
    workbook = XLSX.read(new Uint8Array(buffer), { type: "array" });
  }
  const sheetName = workbook.SheetNames && workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error("文件里没有找到工作表");
  }
  const sheet = workbook.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    blankrows: false,
    defval: "",
    raw: false,
  }) as any[][];
  return (matrix || []).map((row) =>
    (row || []).map((cell) => toText(cell).trim())
  );
}

/**
 * @description 二维数组 → 对象数组（按列映射）
 *   headers[i] 对应对象的第 i 个键；空行会被跳过。
 * @param {string[][]} rows 二维数组（含表头行）
 * @param {string[]} headers 表头（键名）
 */
export function rowsToObjects(
  rows: string[][],
  headers: string[]
): Array<Record<string, any>> {
  if (!Array.isArray(rows) || !rows.length) return [];
  const keys = Array.isArray(headers) ? headers : [];
  return rows
    .filter((row) => Array.isArray(row) && row.some((cell) => toText(cell) !== ""))
    .map((row) => {
      const target: Record<string, any> = {};
      keys.forEach((key, index) => {
        if (!key) return;
        target[key] = row[index] === undefined ? "" : row[index];
      });
      return target;
    });
}

/**
 * @description 生成导入模板（带表头 + 一行示例数据），供用户下载后填写
 * @param {Object} options
 * @param {String} options.filename 文件名（不含扩展名）
 * @param {Array} options.columns 列定义 [{ prop, label, example }]
 */
export async function downloadImportTemplate(options: {
  filename: string;
  columns: ExcelImportColumn[];
}): Promise<void> {
  const XLSX = await loadXlsx();
  const { filename, columns } = options;
  const exportColumns = (columns || []).filter((column) => column && column.prop);
  if (!exportColumns.length) {
    throw new Error("没有可生成的模板列");
  }
  const headers = exportColumns.map((column) => column.label || column.prop);
  const example = exportColumns.map((column) => {
    if (column.example !== undefined && column.example !== null) {
      return column.example;
    }
    switch (column.type) {
      case "int":
      case "long":
        return 1;
      case "decimal":
        return 0.0;
      case "bool":
        return true;
      case "date":
        return "2026-01-01";
      case "datetime":
        return "2026-01-01 00:00:00";
      default:
        return "";
    }
  });
  const sheet = XLSX.utils.aoa_to_sheet([headers, example]);
  sheet["!cols"] = headers.map((header) => ({ wch: guessWidth(header) }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "导入模板");
  const output = XLSX.write(book, { bookType: "xlsx", type: "array" });
  const blob = new Blob([output], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  downloadBlob(
    blob,
    filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`
  );
}

/**
 * @description 按声明类型把字符串值转成合适的 JS 类型
 *   转换失败时返回 { ok: false, message }。
 */
export function castValue(
  raw: any,
  type?: string
): { ok: boolean; value?: any; message?: string } {
  const text = toText(raw).trim();
  if (!text) return { ok: true, value: "" };
  switch (type) {
    case "int":
    case "long": {
      if (!/^-?\d+$/.test(text)) {
        return { ok: false, message: `应为整数，实际是「${text}」` };
      }
      return { ok: true, value: Number(text) };
    }
    case "decimal": {
      if (!/^-?\d+(\.\d+)?$/.test(text)) {
        return { ok: false, message: `应为数字，实际是「${text}」` };
      }
      return { ok: true, value: Number(text) };
    }
    case "bool": {
      const lower = text.toLowerCase();
      if (["1", "true", "yes", "是", "y"].includes(lower)) {
        return { ok: true, value: true };
      }
      if (["0", "false", "no", "否", "n"].includes(lower)) {
        return { ok: true, value: false };
      }
      return { ok: false, message: `应为布尔值（是/否），实际是「${text}」` };
    }
    default:
      return { ok: true, value: text };
  }
}
