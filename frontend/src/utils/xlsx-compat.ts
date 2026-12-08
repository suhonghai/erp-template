/**
 * ★ Excel 兼容层（xlsx-compat）
 *
 *   为什么有这一层：
 *   - 本仓库原来用的是 SheetJS 的社区版 `xlsx@0.18.5`，它带两个高危漏洞：
 *       CVE-2023-30533（Prototype Pollution，HIGH）
 *       CVE-2024-22363（ReDoS，HIGH）
 *     而 **npm registry 上的 `xlsx` 最新版就是 0.18.5**（SheetJS 已撤出 npm registry，
 *     新版只发布在 cdn.sheetjs.com）。本模板要能被 clone 到内网/离线环境安装，
 *     不能依赖外部 CDN，所以换成 npm 上的 `exceljs@4.4.0`（MIT、活跃维护、无已知 CVE）。
 *   - 这一层用 exceljs 实现 SheetJS 的**最小子集**：
 *       utils.aoa_to_sheet / utils.book_new / utils.book_append_sheet /
 *       utils.sheet_to_json / write / read
 *     上层 `src/utils/xlsx.ts` 因此只需要换数据源，**对外 API 与行为保持不变**。
 *
 *   ★ 与 SheetJS 的行为差异（都已刻意对齐或明确取舍）：
 *   - 单元格一律转成**格式化后的字符串**（对应 SheetJS 的 `raw: false`）：
 *     数字 → "30"，布尔 → "TRUE"/"FALSE"，日期 → "2026-01-01" / "2026-01-01 10:30:00"。
 *     exceljs 读出来的日期是 **UTC** 基准的 Date，所以这里一律用 UTC 取值，
 *     避免东八区把日期显示成前一天/后一天。
 *   - SheetJS 能读 `.xls`（BIFF8），**exceljs 不支持** —— `.xls` 由上层直接报错提示。
 *   - CSV 由本文件自己解析（不依赖 exceljs 的 csv 模块，那个依赖 Node stream），
 *     支持引号转义、CRLF、UTF-8 BOM，并自动探测分隔符（, ; \t）。
 */
import ExcelJS from "exceljs";

/** SheetJS 的 `!cols` 语义：wch = 字符宽度 */
export interface CompatColumnWidth {
  wch?: number;
}

/** 单个工作表：写入用 aoa（原始二维数组），读入用 matrix（二维字符串数组） */
export interface CompatSheet {
  /** 写入用的二维数据 */
  aoa?: unknown[][];
  /** 读入用的二维字符串数据 */
  matrix?: string[][];
  /** 列宽（与 `!cols` 等价，两种都认） */
  cols?: CompatColumnWidth[];
  /** SheetJS 的 `!cols` 写法 */
  "!cols"?: CompatColumnWidth[];
}

/** 工作簿 */
export interface CompatBook {
  SheetNames: string[];
  Sheets: Record<string, CompatSheet>;
}

/** sheet_to_json 的选项（只实现用得到的部分） */
export interface SheetToJsonOptions {
  /** 1 = 每行一个数组（本项目只用到这个） */
  header?: number;
  /** false = 丢掉全空行 */
  blankrows?: boolean;
  /** 缺失单元格的默认值 */
  defval?: unknown;
  /** false = 返回格式化后的字符串（本项目只要 false） */
  raw?: boolean;
}

/* ------------------------------------------------------------------ *
 *  值 → 字符串
 * ------------------------------------------------------------------ */

const pad2 = (value: number): string => String(value).padStart(2, "0");

/**
 * exceljs 读出来的日期是 UTC 基准的 Date，
 * 所以这里**必须用 UTC 取值**，否则东八区会偏移成前一天。
 */
const formatDate = (date: Date): string => {
  const day = `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(
    date.getUTCDate()
  )}`;
  const hasTime =
    date.getUTCHours() ||
    date.getUTCMinutes() ||
    date.getUTCSeconds() ||
    date.getUTCMilliseconds();
  return hasTime
    ? `${day} ${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}:${pad2(
        date.getUTCSeconds()
      )}`
    : day;
};

/** 把 exceljs 的单元格值转成字符串（对应 SheetJS `raw: false`） */
const valueToText = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (value instanceof Date) return formatDate(value);
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    // 公式：取计算结果
    if ("result" in record) return valueToText(record.result);
    // 富文本：拼接所有片段
    if ("richText" in record) {
      const parts = record.richText as Array<{ text?: string }>;
      return parts.map((part) => part?.text ?? "").join("");
    }
    // 超链接：取显示文本
    if ("text" in record) return String(record.text ?? "");
    // 错误值（#REF! 之类）：当空处理
    if ("error" in record) return "";
    return "";
  }
  return String(value);
};

/** 写入 exceljs 前把值规整一下（null/undefined → 空单元格） */
const normalizeCell = (value: unknown): string | number | boolean | Date | null => {
  if (value === undefined || value === null) return null;
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    value instanceof Date
  ) {
    return value;
  }
  return JSON.stringify(value);
};

/* ------------------------------------------------------------------ *
 *  CSV
 * ------------------------------------------------------------------ */

/** 猜分隔符：取第一行里出现最多的那个候选（, ; \t） */
const detectDelimiter = (text: string): string => {
  const candidates = [",", ";", "\t"];
  let best = ",";
  let bestCount = 0;
  const firstLine = text.split(/\r?\n/)[0] || "";
  let inQuotes = false;
  const counts: Record<string, number> = { ",": 0, ";": 0, "\t": 0 };
  for (let index = 0; index < firstLine.length; index += 1) {
    const char = firstLine[index];
    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && char in counts) counts[char] += 1;
  }
  for (const candidate of candidates) {
    if (counts[candidate] > bestCount) {
      bestCount = counts[candidate];
      best = candidate;
    }
  }
  return best;
};

/** 解析 CSV 文本 → 二维字符串数组（支持引号转义、CRLF、BOM） */
const parseCsv = (input: string): string[][] => {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  const pushField = () => {
    row.push(field);
    field = "";
  };
  const pushRow = () => {
    pushField();
    rows.push(row);
    row = [];
  };

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
      continue;
    }
    if (char === delimiter) {
      pushField();
      continue;
    }
    if (char === "\r") continue; // CRLF 里的 CR 忽略
    if (char === "\n") {
      pushRow();
      continue;
    }
    field += char;
  }
  // 收尾：最后一行没有换行符时也要吐出来
  if (field !== "" || row.length) pushRow();
  return rows;
};

/* ------------------------------------------------------------------ *
 *  SheetJS 兼容 API
 * ------------------------------------------------------------------ */

export const utils = {
  /** 二维数组 → 工作表 */
  aoa_to_sheet(aoa: unknown[][]): CompatSheet {
    return { aoa: (aoa || []).map((row) => (row || []).slice()) };
  },

  /** 新建工作簿 */
  book_new(): CompatBook {
    return { SheetNames: [], Sheets: {} };
  },

  /** 把工作表挂到工作簿上 */
  book_append_sheet(book: CompatBook, sheet: CompatSheet, name: string): void {
    if (!book.SheetNames) book.SheetNames = [];
    if (!book.Sheets) book.Sheets = {};
    book.SheetNames.push(name);
    book.Sheets[name] = sheet;
  },

  /**
   * 工作表 → 二维数组（header: 1）
   * blankrows: false 时丢掉全空行；缺列用 defval 补。
   */
  sheet_to_json(
    sheet: CompatSheet,
    options: SheetToJsonOptions = {}
  ): string[][] {
    const rows = sheet?.matrix || [];
    const defval = options.defval === undefined ? "" : options.defval;
    const kept = rows.filter((row) => {
      if (options.blankrows !== false) return true;
      return !(row || []).every(
        (cell) => cell === undefined || cell === null || cell === ""
      );
    });
    // ★ SheetJS 的 sheet_to_json 会把每行补齐到整张表的最大列数（缺列用 defval）
    const width = kept.reduce((max, row) => Math.max(max, (row || []).length), 0);
    return kept.map((row) => {
      const cells = (row || []).map((cell) =>
        cell === undefined || cell === null ? String(defval) : cell
      );
      while (cells.length < width) cells.push(String(defval));
      return cells;
    });
  },
};

/**
 * 读文件 → 工作簿
 * - type: "string" → 当 CSV 文本解析
 * - type: "array"  → 当二进制 .xlsx 解析（走 exceljs）
 */
export async function read(
  data: string | Uint8Array | ArrayBuffer,
  options: { type?: string } = {}
): Promise<CompatBook> {
  if (options.type === "string") {
    const matrix = parseCsv(String(data));
    return { SheetNames: ["Sheet1"], Sheets: { Sheet1: { matrix } } };
  }

  const bytes =
    data instanceof Uint8Array
      ? data
      : data instanceof ArrayBuffer
        ? new Uint8Array(data)
        : new Uint8Array();
  const workbook = new ExcelJS.Workbook();
  // ★ 复制一份，避开 byteOffset（Uint8Array 视图的 buffer 可能是更大的那块）
  //   exceljs 的类型签名要求 Buffer，这里给 ArrayBuffer（运行时 JSZip 两者都吃）
  const copy = new Uint8Array(bytes);
  await workbook.xlsx.load(copy.buffer as ArrayBuffer);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) return { SheetNames: [], Sheets: {} };

  const matrix: string[][] = [];
  worksheet.eachRow({ includeEmpty: false }, (row) => {
    const values: string[] = [];
    for (let index = 1; index <= row.cellCount; index += 1) {
      values.push(valueToText(row.getCell(index).value));
    }
    matrix.push(values);
  });

  const name = worksheet.name || "Sheet1";
  return { SheetNames: [name], Sheets: { [name]: { matrix } } };
}

/**
 * 工作簿 → 二进制（.xlsx）
 * 返回 Uint8Array，可以直接塞进 Blob。
 */
export async function write(
  book: CompatBook,
  options: { bookType?: string; type?: string } = {}
): Promise<Uint8Array<ArrayBuffer>> {
  const workbook = new ExcelJS.Workbook();
  const names = book?.SheetNames?.length
    ? book.SheetNames
    : Object.keys(book?.Sheets || {});
  if (!names.length) throw new Error("工作簿里没有工作表");

  for (const name of names) {
    const sheet = book.Sheets?.[name];
    const worksheet = workbook.addWorksheet(name);
    const aoa = sheet?.aoa || [];
    aoa.forEach((row) => {
      worksheet.addRow((row || []).map(normalizeCell));
    });
    const widths = sheet?.["!cols"] || sheet?.cols || [];
    widths.forEach((column, index) => {
      const width = column?.wch;
      if (typeof width === "number" && width > 0) {
        worksheet.getColumn(index + 1).width = width;
      }
    });
  }

  // Node 下返回 Buffer，浏览器 bundle 下返回 ArrayBuffer，两种都转成 Uint8Array
  const raw = (await workbook.xlsx.writeBuffer()) as unknown;
  return raw instanceof Uint8Array
    ? new Uint8Array(raw)
    : new Uint8Array(raw as ArrayBuffer);
}
