import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import ElementPlus, { ElMessage } from "element-plus";
import ExcelImportButton from "@/components/erp/ExcelImportButton.vue";
import type { ExcelImportColumn } from "@/utils/xlsx";

/**
 * ★ ExcelImportButton 是本仓库最复杂的组件：
 *   选文件 → 解析 Excel → 自动猜字段映射 → 用户确认/调整 → 必填与类型校验 → 把对象数组抛出去。
 *
 *   ★ 坑 1：xlsx 是**动态 import** 的（见 @/utils/xlsx 里的 loadXlsx）。
 *     这里用 `vi.mock("xlsx")` 把第三方库换成自己造的数据，
 *     这样「表头识别 / 列映射 / 类型转换」这些纯逻辑才能被确定性地测到。
 *     ★ 组件（经由 @/utils/xlsx）用到的 xlsx API 全都要在 mock 里补齐：
 *       读：read / utils.sheet_to_json
 *       写：utils.aoa_to_sheet / utils.book_new / utils.book_append_sheet / write
 *     少一个，解析或下载分支就会直接抛错。
 *
 *   ★ 坑 2：el-upload 的 on-change 在 Element Plus 里是 **prop**（不是 emit），
 *     所以要通过 `upload.vm.$props.onChange` 拿回调再手动调用。
 *
 *   ★ 坑 3：el-dialog 默认 append-to-body=false，**内容就渲染在组件自己的 DOM 里**
 *     （teleport 是 disabled 的），所以 wrapper.findAll("button") 能直接拿到弹窗里的按钮；
 *     但 el-dialog 是「首次打开才渲染」，所以断言前必须先让弹窗打开。
 *
 *   ★ 坑 4：组件内部有些状态没有纯 UI 入口（模糊匹配要在 select 里一点点选出来），
 *     所以通过 `wrapper.vm` 访问 —— Vue 3 的 <script setup> 在 dev 模式下会把
 *     setup 里的绑定挂到组件实例上，VTU 也专门为此做了 proxy。
 *     这只是为了拿内部状态做断言，**没有为此改动组件源码**。
 */

const xlsxMock = vi.hoisted(() => ({
  /** parseExcelFile 读出来的二维数组（第一行是表头，其余是数据行） */
  matrix: [] as string[][],
  /** 让 XLSX.read 抛错，用来测「解析失败」分支 */
  readError: "",
  /** 让 XLSX.write 抛错，用来测「模板生成失败」分支 */
  writeError: "",
}));

vi.mock("xlsx", () => ({
  read: () => {
    if (xlsxMock.readError) throw new Error(xlsxMock.readError);
    return {
      SheetNames: ["Sheet1"],
      Sheets: { Sheet1: { __matrix: xlsxMock.matrix } },
    };
  },
  write: () => {
    if (xlsxMock.writeError) throw new Error(xlsxMock.writeError);
    return new Uint8Array([1, 2, 3]);
  },
  utils: {
    sheet_to_json: (sheet: { __matrix: string[][] }) => sheet.__matrix,
    aoa_to_sheet: (aoa: string[][]) => ({ __aoa: aoa }),
    book_new: () => ({
      SheetNames: [] as string[],
      Sheets: {} as Record<string, unknown>,
    }),
    book_append_sheet: (
      book: { SheetNames: string[]; Sheets: Record<string, unknown> },
      sheet: unknown,
      name: string
    ) => {
      book.SheetNames.push(name);
      book.Sheets[name] = sheet;
    },
  },
}));

let wrappers: VueWrapper<any>[] = [];

/** 组件的 props 类型（和 defineProps 对齐） */
interface ImportProps {
  columns: ExcelImportColumn[];
  accept?: string;
  text?: string;
  buttonType?: "default" | "primary" | "success" | "warning" | "danger" | "info";
  size?: "large" | "default" | "small";
  disabled?: boolean;
  loading?: boolean;
}

/** 组件内部状态（通过 wrapper.vm 访问，见文件头说明） */
interface ImportVm {
  guessMapping: (header: string) => string;
  normalize: (text: unknown) => string;
  columnLabel: (column: ExcelImportColumn) => string;
  exportColumns: ExcelImportColumn[];
  unmappedRequired: string[];
  fileHeaders: Array<{ index: number; name: string; sample: string }>;
  mapping: Record<number, string>;
  mappingVisible: boolean;
  resultVisible: boolean;
  errors: Array<{ row: number; field: string; message: string }>;
  sheetRows: string[][];
  handleStartImport: () => Promise<void>;
  handleMappingClosed: () => void;
}

/** el-upload 的回调 prop */
interface UploadProps {
  $props: {
    accept: string;
    onChange?: (file: unknown, files?: unknown[]) => void;
  };
}

const columns: ExcelImportColumn[] = [
  { prop: "name", label: "姓名", required: true },
  { prop: "age", label: "年龄", type: "int" },
  { prop: "remark", label: "备注" },
];

/** ElMessage 的返回值在测试里用不到，桩成一个只有 close 的对象即可 */
const messageStub = { close: () => {} };

function mountImport(props: Partial<ImportProps> = {}) {
  const wrapper = mount(ExcelImportButton, {
    props: { columns, ...props },
    global: { plugins: [ElementPlus] },
    attachTo: document.body,
  });
  wrappers.push(wrapper);
  return wrapper;
}

/** 组件内部状态（<script setup> 的绑定在 dev 模式下挂到了实例上） */
function vmOf(wrapper: VueWrapper<any>): ImportVm {
  return wrapper.vm as unknown as ImportVm;
}

/** 内部的 el-upload */
function uploadOf(wrapper: VueWrapper<any>): UploadProps {
  return wrapper.findComponent({ name: "ElUpload" }).vm as unknown as UploadProps;
}

/**
 * 等若干个宏任务，把组件里的 await 链路（动态 import / Promise / 过渡动画）跑干净。
 * 刻意不用 flushPromises —— 它会和 el-dialog / el-table 的 rAF 布局循环互相踩。
 */
async function settle(times = 3): Promise<void> {
  for (let index = 0; index < times; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

/** 模拟在 el-upload 里选了一个文件（on-change 走的是 el-upload 的 prop） */
async function selectFile(wrapper: VueWrapper<any>, name = "数据.xlsx"): Promise<void> {
  const file = new File(["xlsx-content"], name, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  uploadOf(wrapper).$props.onChange?.({ raw: file, name: file.name });
  await settle();
}

/** 按文案找按钮（弹窗内容也在 wrapper 的 DOM 里，见文件头说明） */
function buttonByText(wrapper: VueWrapper<any>, text: string): HTMLButtonElement | undefined {
  const target = text.replace(/\s/g, "");
  return wrapper
    .findAll("button")
    .map((button) => button.element as HTMLButtonElement)
    .find((button) => (button.textContent || "").replace(/\s/g, "") === target);
}

/** 取某个事件第一次 emit 出去的第一个参数 */
function firstEmit(wrapper: VueWrapper<any>, event: string): unknown {
  const emitted = wrapper.emitted(event);
  return emitted && emitted.length ? emitted[0][0] : undefined;
}

/**
 * 模拟「映射弹窗关闭动画播完」。
 * ★ jsdom 里没有 CSS 过渡时长，el-dialog 的离场过渡不会自然结束，
 *   它就不会抛 "closed" 事件，组件的 @closed="handleMappingClosed" 也就不会跑。
 *   这里手动 emit 一下，等价于真实浏览器里动画结束的那一刻。
 */
function closeDialog(wrapper: VueWrapper<any>): void {
  wrapper.findComponent({ name: "ElDialog" }).vm.$emit("closed");
}

/** 取某个事件第一次 emit 出去的第一个参数（收窄成指定类型） */
function firstEmitAs<T>(wrapper: VueWrapper<any>, event: string): T | undefined {
  const emitted = wrapper.emitted(event);
  return emitted && emitted.length ? (emitted[0][0] as T) : undefined;
}

/** 校验问题列表的类型 */
type Problems = Array<{ row: number; field: string; message: string }>;

beforeEach(() => {
  xlsxMock.matrix = [];
  xlsxMock.readError = "";
  xlsxMock.writeError = "";
  // jsdom 没有实现 URL.createObjectURL（setup.ts 里补过，这里再补一次以便断言调用次数）
  window.URL.createObjectURL = vi.fn(() => "blob:mock");
  window.URL.revokeObjectURL = vi.fn();
  // jsdom 未实现 <a download> 的点击导航，会刷 "Not implemented" 噪音
  HTMLAnchorElement.prototype.click = vi.fn();
});

afterEach(() => {
  wrappers.forEach((wrapper) => wrapper.unmount());
  wrappers = [];
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("ExcelImportButton —— 基本渲染", () => {
  it("渲染出「导入」和「下载模板」两个按钮", () => {
    const wrapper = mountImport();
    const labels = wrapper.findAll("button").map((b) => b.text());
    expect(labels).toContain("导入");
    expect(labels).toContain("下载模板");
  });

  it("自定义 text 文案生效", () => {
    const wrapper = mountImport({ text: "批量导入" });
    expect(buttonByText(wrapper, "批量导入")).toBeTruthy();
  });

  it("accept 默认是 .xlsx,.csv，且能自定义", () => {
    // ★ 默认值里**没有 .xls** —— 底层换成了 exceljs，读不了 BIFF8(.xls)。
    //   把 .xls 留在 accept 里，只会让用户在文件选择框里选到它、然后才报错。
    //   （原来断言的是 ".xlsx,.xls,.csv"，那是 SheetJS 时代的事实，已随换库失效。）
    expect(uploadOf(mountImport()).$props.accept).toBe(".xlsx,.csv");
    expect(uploadOf(mountImport({ accept: ".csv" })).$props.accept).toBe(".csv");
  });

  it("disabled 时按钮不可点", () => {
    const wrapper = mountImport({ disabled: true });
    expect(buttonByText(wrapper, "导入")?.disabled).toBe(true);
  });

  it("★ columnLabel 拼成「中文名（字段名）」，没有中文名时只用字段名", () => {
    const vm = vmOf(mountImport());
    expect(vm.columnLabel({ prop: "name", label: "姓名" })).toBe("姓名（name）");
    expect(vm.columnLabel({ prop: "name", label: "" })).toBe("name");
  });

  it("★ exportColumns 过滤掉没有 prop 的列", () => {
    const vm = vmOf(
      mountImport({
        columns: [
          { prop: "name", label: "姓名" },
          { label: "没有 prop 的列" },
        ] as ExcelImportColumn[],
      })
    );
    expect(vm.exportColumns.map((c) => c.prop)).toEqual(["name"]);
  });
});

describe("ExcelImportButton —— 自动猜测列映射", () => {
  it("★ 第一级：表头和 prop 完全相同（忽略大小写/空格/下划线/括号）", () => {
    const vm = vmOf(mountImport());
    expect(vm.guessMapping("name")).toBe("name");
    expect(vm.guessMapping(" Name ")).toBe("name");
    expect(vm.guessMapping("NAME")).toBe("name");
  });

  it("★ 第二级：表头和 label 完全相同", () => {
    const vm = vmOf(mountImport());
    expect(vm.guessMapping("姓名")).toBe("name");
    expect(vm.guessMapping(" 年龄 ")).toBe("age");
  });

  it("★ 第三级：模糊匹配（互相包含）", () => {
    const vm = vmOf(mountImport());
    // "用户姓名" 包含 label "姓名"
    expect(vm.guessMapping("用户姓名")).toBe("name");
    // "user_name" 归一化后是 "username"，包含 prop "name"
    expect(vm.guessMapping("user_name")).toBe("name");
    // "备注信息" 包含 label "备注"
    expect(vm.guessMapping("备注信息")).toBe("remark");
  });

  it("★ 匹配不上就返回空串（该列不导入）", () => {
    const vm = vmOf(mountImport());
    expect(vm.guessMapping("完全不相关的表头")).toBe("");
    expect(vm.guessMapping("")).toBe("");
  });

  it("★ 归一化会去掉空格、下划线、连字符、括号、冒号、斜杠等", () => {
    const vm = vmOf(mountImport());
    expect(vm.normalize("user name")).toBe("username");
    expect(vm.normalize("user_name")).toBe("username");
    expect(vm.normalize("user-name")).toBe("username");
    expect(vm.normalize("user(name)")).toBe("username");
    expect(vm.normalize("姓名：")).toBe("姓名");
    expect(vm.normalize("a/b")).toBe("ab");
    expect(vm.normalize(null)).toBe("");
  });

  it("★ 精确匹配 prop 优先于精确匹配 label", () => {
    const vm = vmOf(
      mountImport({
        columns: [
          { prop: "age", label: "name" },
          { prop: "name", label: "年龄" },
        ] as ExcelImportColumn[],
      })
    );
    // "name" 既是第一个列的 label 又是第二个列的 prop —— prop 优先
    expect(vm.guessMapping("name")).toBe("name");
  });

  it("★ 选完文件后自动映射结果写进 mapping", async () => {
    xlsxMock.matrix = [["姓名", "年龄"], ["张三", "30"]];
    const wrapper = mountImport();
    await selectFile(wrapper);

    expect(vmOf(wrapper).mapping).toEqual({ 0: "name", 1: "age" });
  });

  it("★ 选完文件后打开映射弹窗，表头带索引与样例值", async () => {
    xlsxMock.matrix = [["姓名", "年龄"], ["张三", "30"]];
    const wrapper = mountImport();
    await selectFile(wrapper);

    expect(vmOf(wrapper).mappingVisible).toBe(true);
    expect(vmOf(wrapper).fileHeaders).toEqual([
      { index: 0, name: "姓名", sample: "张三" },
      { index: 1, name: "年龄", sample: "30" },
    ]);
  });
});

describe("ExcelImportButton —— 解析文件", () => {
  it("★ 文件里没有数据时提示并抛出 error", async () => {
    const warning = vi.spyOn(ElMessage, "warning").mockImplementation(() => messageStub);
    xlsxMock.matrix = [];
    const wrapper = mountImport();
    await selectFile(wrapper);

    expect(warning).toHaveBeenCalledWith("文件里没有读到任何数据");
    expect(wrapper.emitted("error")).toBeTruthy();
    expect(vmOf(wrapper).mappingVisible).toBe(false);
  });

  it("★ 文件里只有表头没有数据行时提示并抛出 error", async () => {
    const warning = vi.spyOn(ElMessage, "warning").mockImplementation(() => messageStub);
    xlsxMock.matrix = [["姓名", "年龄"]];
    const wrapper = mountImport();
    await selectFile(wrapper);

    expect(warning).toHaveBeenCalledWith("文件里只有表头，没有数据行");
    expect(wrapper.emitted("error")).toBeTruthy();
  });

  it("★ 解析抛错时提示「解析失败」并抛出 error", async () => {
    const error = vi.spyOn(ElMessage, "error").mockImplementation(() => messageStub);
    xlsxMock.readError = "文件损坏";
    const wrapper = mountImport();
    await selectFile(wrapper);

    expect(error).toHaveBeenCalledWith("解析失败：文件损坏");
    expect(wrapper.emitted("error")).toBeTruthy();
  });

  it("选中的文件没有 raw 时什么都不做", async () => {
    const wrapper = mountImport();
    uploadOf(wrapper).$props.onChange?.({ name: "x.xlsx" });
    await settle();

    expect(wrapper.emitted("error")).toBeFalsy();
    expect(vmOf(wrapper).mappingVisible).toBe(false);
  });

  it("★ 解析成功后把整张表存进 sheetRows（第一行是表头）", async () => {
    xlsxMock.matrix = [["姓名", "年龄"], ["张三", "30"]];
    const wrapper = mountImport();
    await selectFile(wrapper);

    expect(vmOf(wrapper).sheetRows).toEqual([["姓名", "年龄"], ["张三", "30"]]);
  });
});

describe("ExcelImportButton —— 必填列校验", () => {
  it("★ 必填列没被映射时列进 unmappedRequired", async () => {
    xlsxMock.matrix = [["完全不相关的表头"], ["张三"]];
    const wrapper = mountImport();
    await selectFile(wrapper);

    expect(vmOf(wrapper).mapping).toEqual({});
    expect(vmOf(wrapper).unmappedRequired).toEqual(["姓名"]);
  });

  it("★ 必填列没被映射时「开始导入」按钮是禁用的，且弹窗里有告警", async () => {
    xlsxMock.matrix = [["完全不相关的表头"], ["张三"]];
    const wrapper = mountImport();
    await selectFile(wrapper);

    expect(buttonByText(wrapper, "开始导入")?.disabled).toBe(true);
    expect(wrapper.text()).toContain("必填字段未映射：姓名");
  });

  it("必填列已映射时没有未映射项，按钮可点", async () => {
    xlsxMock.matrix = [["姓名"], ["张三"]];
    const wrapper = mountImport();
    await selectFile(wrapper);

    expect(vmOf(wrapper).unmappedRequired).toEqual([]);
    expect(buttonByText(wrapper, "开始导入")?.disabled).toBe(false);
    expect(wrapper.text()).not.toContain("必填字段未映射");
  });

  it("未映射的必填列用中文名展示", async () => {
    xlsxMock.matrix = [["x"], ["1"]];
    const wrapper = mountImport({
      columns: [{ prop: "code", label: "编码", required: true }] as ExcelImportColumn[],
    });
    await selectFile(wrapper);

    expect(vmOf(wrapper).unmappedRequired).toEqual(["编码"]);
  });

  it("★ 空 label 的列不再吞掉所有表头", async () => {
    // 回归用例：模糊匹配里 `normalized.includes(normalize(column.label))`
    // 在 label 为空时恒为 true（任何字符串都包含空串），
    // 一旦某列没写 label，所有表头都会被它抢走、后面的列反而匹配不上。
    // 现在空 label 的列不参与模糊匹配。
    xlsxMock.matrix = [["x"], ["1"]];
    const wrapper = mountImport({
      columns: [{ prop: "code", label: "", required: true }] as ExcelImportColumn[],
    });
    await selectFile(wrapper);

    expect(vmOf(wrapper).mapping).toEqual({});
    expect(vmOf(wrapper).unmappedRequired).toEqual(["code"]);
  });

  it("★ 空 label 的列不参与模糊匹配，但有 label 的列仍能正常模糊匹配", () => {
    const vm = vmOf(
      mountImport({
        columns: [
          { prop: "code", label: "" },
          { prop: "name", label: "姓名" },
        ] as ExcelImportColumn[],
      })
    );
    // 空 label 的列抢不走表头
    expect(vm.guessMapping("x")).toBe("");
    // 后面的列照常模糊匹配
    expect(vm.guessMapping("用户姓名")).toBe("name");
    expect(vm.guessMapping("姓名")).toBe("name");
  });

  it("★ 空 label 的列仍然能按 prop 参与模糊匹配", () => {
    const vm = vmOf(
      mountImport({
        columns: [{ prop: "user_name", label: "" }] as ExcelImportColumn[],
      })
    );
    // prop 有值 → 照样能按 prop 模糊匹配上（归一化后 username 包含 user）
    expect(vm.guessMapping("user")).toBe("user_name");
    // 匹配不上的表头依然不映射
    expect(vm.guessMapping("不相关")).toBe("");
  });

  it("★ 没有 prop 的列不参与任何匹配（exportColumns 已经先把它滤掉了）", () => {
    const vm = vmOf(
      mountImport({
        columns: [
          { prop: "", label: "姓名" },
          { prop: "age", label: "年龄" },
        ] as ExcelImportColumn[],
      })
    );
    // 空 prop 的列压根进不了 exportColumns，也就无从匹配
    expect(vm.exportColumns.map((c) => c.prop)).toEqual(["age"]);
    expect(vm.guessMapping("姓名")).toBe("");
    expect(vm.guessMapping("年龄")).toBe("age");
  });
});

describe("ExcelImportButton —— 导入与类型转换", () => {
  it("★ 导入成功抛出 success，数据按列定义组装并做了类型转换", async () => {
    xlsxMock.matrix = [["姓名", "年龄", "备注"], ["张三", "30", "备注一"]];
    const wrapper = mountImport();
    await selectFile(wrapper);

    buttonByText(wrapper, "开始导入")?.click();
    await settle();

    const result = firstEmitAs<Array<Record<string, unknown>>>(wrapper, "success");
    expect(result).toBeTruthy();
    // age 声明的是 int → 应该被转成数字而不是字符串
    expect(result?.[0]).toEqual({ name: "张三", age: 30, remark: "备注一" });
  });

  it("★ 导入成功关闭映射弹窗", async () => {
    xlsxMock.matrix = [["姓名"], ["张三"]];
    const wrapper = mountImport();
    await selectFile(wrapper);
    expect(vmOf(wrapper).mappingVisible).toBe(true);

    buttonByText(wrapper, "开始导入")?.click();
    await settle();

    expect(vmOf(wrapper).mappingVisible).toBe(false);
  });

  it("★ 类型转换失败时抛出 error 并打开结果弹窗", async () => {
    xlsxMock.matrix = [["姓名", "年龄"], ["张三", "不是数字"]];
    const wrapper = mountImport();
    await selectFile(wrapper);

    buttonByText(wrapper, "开始导入")?.click();
    await settle();

    const problems = firstEmitAs<Problems>(wrapper, "error");
    expect(problems).toHaveLength(1);
    expect(problems?.[0].row).toBe(2);
    expect(problems?.[0].field).toBe("年龄");
    expect(problems?.[0].message).toContain("应为整数");
    expect(vmOf(wrapper).resultVisible).toBe(true);
    expect(vmOf(wrapper).errors).toHaveLength(1);
    expect(wrapper.emitted("success")).toBeFalsy();
  });

  it("★ 必填字段为空时报错，行号按 Excel 实际行号算（数据从第 2 行开始）", async () => {
    xlsxMock.matrix = [["姓名", "年龄"], ["", "30"], ["李四", "25"]];
    const wrapper = mountImport();
    await selectFile(wrapper);

    buttonByText(wrapper, "开始导入")?.click();
    await settle();

    const problems = firstEmitAs<Problems>(wrapper, "error");
    expect(problems).toHaveLength(1);
    expect(problems?.[0].row).toBe(2);
    expect(problems?.[0].field).toBe("姓名");
    expect(problems?.[0].message).toBe("必填字段「姓名」为空");
  });

  it("★ 出错时关闭映射弹窗、改开结果弹窗", async () => {
    xlsxMock.matrix = [["姓名", "年龄"], ["", "30"]];
    const wrapper = mountImport();
    await selectFile(wrapper);

    buttonByText(wrapper, "开始导入")?.click();
    await settle();

    expect(vmOf(wrapper).mappingVisible).toBe(false);
    expect(vmOf(wrapper).resultVisible).toBe(true);
  });

  it("★ 整行都是空的行会被直接丢掉（rowsToObjects 会跳过全空行）", async () => {
    // 这是 @/utils/xlsx 的既有行为：全空行不参与校验，
    // 所以「一整行都没填」不会报错，只有部分列没填才会报。
    xlsxMock.matrix = [["姓名", "年龄"], [""]];
    const wrapper = mountImport();
    await selectFile(wrapper);

    buttonByText(wrapper, "开始导入")?.click();
    await settle();

    expect(wrapper.emitted("error")).toBeFalsy();
    const result = firstEmitAs<Array<Record<string, unknown>>>(wrapper, "success");
    expect(result).toEqual([]);
  });

  it("没有映射到任何列的必填项会让每一行都报错", async () => {
    // 注意：这种情况下「开始导入」按钮是禁用的（unmappedRequired 非空），
    // 所以 UI 上根本点不动，这里直接调内部方法验证校验逻辑本身。
    xlsxMock.matrix = [["x"], ["1"]];
    const wrapper = mountImport();
    await selectFile(wrapper);

    await vmOf(wrapper).handleStartImport();

    const problems = firstEmitAs<Problems>(wrapper, "error");
    expect(problems).toHaveLength(1);
    expect(problems?.[0].message).toContain("必填字段");
  });

  it("布尔与小数类型的转换也走同一条链路", async () => {
    xlsxMock.matrix = [["启用", "金额"], ["是", "12.5"]];
    const wrapper = mountImport({
      columns: [
        { prop: "enabled", label: "启用", type: "bool" },
        { prop: "amount", label: "金额", type: "decimal" },
      ] as ExcelImportColumn[],
    });
    await selectFile(wrapper);

    buttonByText(wrapper, "开始导入")?.click();
    await settle();

    const result = firstEmitAs<Array<Record<string, unknown>>>(wrapper, "success");
    expect(result?.[0]).toEqual({ enabled: true, amount: 12.5 });
  });
});

describe("ExcelImportButton —— 下载模板与错误明细", () => {
  it("★ 点「下载模板」会触发一次 Blob 下载", async () => {
    const wrapper = mountImport();
    buttonByText(wrapper, "下载模板")?.click();
    await settle();

    expect(window.URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(window.URL.revokeObjectURL).toHaveBeenCalledTimes(1);
  });

  it("没有可生成的模板列时只提示、不下载", async () => {
    const warning = vi.spyOn(ElMessage, "warning").mockImplementation(() => messageStub);
    const wrapper = mountImport({ columns: [] });
    buttonByText(wrapper, "下载模板")?.click();
    await settle();

    expect(warning).toHaveBeenCalledWith("没有可生成的模板列");
    expect(window.URL.createObjectURL).not.toHaveBeenCalled();
  });

  it("★ 模板生成失败时提示错误", async () => {
    const error = vi.spyOn(ElMessage, "error").mockImplementation(() => messageStub);
    xlsxMock.writeError = "写文件失败";
    const wrapper = mountImport();
    buttonByText(wrapper, "下载模板")?.click();
    await settle();

    expect(error).toHaveBeenCalledWith("模板生成失败：写文件失败");
  });

  it("★ 点「下载错误明细」会导出带行号/字段/问题的 CSV", async () => {
    xlsxMock.matrix = [["姓名", "年龄"], ["", "不是数字"]];
    const wrapper = mountImport();
    await selectFile(wrapper);
    buttonByText(wrapper, "开始导入")?.click();
    await settle();
    expect(vmOf(wrapper).resultVisible).toBe(true);

    const downloadButton = buttonByText(wrapper, "下载错误明细");
    expect(downloadButton).toBeTruthy();
    downloadButton?.click();
    await settle();

    expect(window.URL.createObjectURL).toHaveBeenCalledTimes(1);
    const createObjectURL = window.URL.createObjectURL as unknown as {
      mock: { calls: unknown[][] };
    };
    const blob = createObjectURL.mock.calls[0][0] as Blob;
    const text = await blob.text();
    expect(text).toContain("行号");
    expect(text).toContain("姓名");
    expect(text).toContain("必填字段");
  });
});

describe("ExcelImportButton —— 弹窗交互", () => {
  it("★ 用户取消映射时抛出 cancel 事件", async () => {
    xlsxMock.matrix = [["姓名"], ["张三"]];
    const wrapper = mountImport();
    await selectFile(wrapper);

    buttonByText(wrapper, "取 消")?.click();
    await settle();
    // 弹窗关掉了
    expect(vmOf(wrapper).mappingVisible).toBe(false);

    // ★ jsdom 里 el-dialog 的离场过渡不会自然结束（没有 CSS 过渡时长），
    //   所以「closed」事件不会自动触发，这里手动补一发，
    //   模拟「关闭动画播完」——组件的 @closed="handleMappingClosed" 才会跑。
    closeDialog(wrapper);

    expect(wrapper.emitted("cancel")).toBeTruthy();
    // 取消后本次解析结果被丢掉
    expect(vmOf(wrapper).sheetRows).toEqual([]);
    expect(vmOf(wrapper).fileHeaders).toEqual([]);
    expect(vmOf(wrapper).mapping).toEqual({});
  });

  it("★ 导入成功后关闭映射弹窗不会抛出 cancel（suppressCancel）", async () => {
    xlsxMock.matrix = [["姓名"], ["张三"]];
    const wrapper = mountImport();
    await selectFile(wrapper);

    buttonByText(wrapper, "开始导入")?.click();
    await settle();
    expect(vmOf(wrapper).mappingVisible).toBe(false);

    closeDialog(wrapper);

    expect(wrapper.emitted("cancel")).toBeFalsy();
    // 关闭后内部解析结果同样被清掉
    expect(vmOf(wrapper).sheetRows).toEqual([]);
    expect(vmOf(wrapper).fileHeaders).toEqual([]);
    expect(vmOf(wrapper).mapping).toEqual({});
  });

  it("★ 关闭映射弹窗会清空本次解析结果", async () => {
    xlsxMock.matrix = [["姓名"], ["张三"]];
    const wrapper = mountImport();
    await selectFile(wrapper);

    const vm = vmOf(wrapper);
    vm.mappingVisible = false;
    vm.handleMappingClosed();

    expect(vm.sheetRows).toEqual([]);
    expect(vm.fileHeaders).toEqual([]);
    expect(vm.mapping).toEqual({});
    expect(wrapper.emitted("cancel")).toBeTruthy();
  });

  it("★ 映射弹窗还开着时调用关闭处理不会误清数据", async () => {
    xlsxMock.matrix = [["姓名"], ["张三"]];
    const wrapper = mountImport();
    await selectFile(wrapper);

    // mappingVisible 还是 true → 直接 return，什么都不做
    vmOf(wrapper).handleMappingClosed();

    expect(vmOf(wrapper).sheetRows).toHaveLength(2);
    expect(wrapper.emitted("cancel")).toBeFalsy();
  });
});
