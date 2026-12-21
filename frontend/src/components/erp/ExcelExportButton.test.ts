import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import ElementPlus, { ElMessage } from "element-plus";
import ExcelExportButton from "@/components/erp/ExcelExportButton.vue";
import type { ExcelColumn } from "@/utils/xlsx";

/**
 * ★ ExcelExportButton 里有两套导出实现：
 *   - xlsx 分支：走 @/utils/xlsx 的 exportToExcel（内部 **动态 import** xlsx 库）；
 *   - csv  分支：组件自己拼 CSV 文本并触发下载。
 *
 *   ★ 为什么 mock 掉 "xlsx"：
 *     xlsx 是动态 import 的（见 src/utils/xlsx.ts），在 jsdom 里能跑但很慢，
 *     而且第三方库的行为不是我们要测的东西。这里把模块本体替换掉，
 *     只断言「xlsx 分支确实加载并调用了 xlsx」。
 */

/** vi.mock 的工厂函数会被提升到文件顶部，不能直接引用外层变量 —— 用 vi.hoisted 兜住 */
const { xlsxWrite } = vi.hoisted(() => ({
  xlsxWrite: vi.fn(
    (
      _workbook: unknown,
      _options?: { bookType?: string; type?: string }
    ) => new Uint8Array([1, 2, 3])
  ),
}));

/** mock 出来的 workbook 结构（只保留 utils 用到的那几个方法） */
interface MockWorkbook {
  SheetNames: string[];
  Sheets: Record<string, unknown>;
}

vi.mock("xlsx", () => ({
  utils: {
    aoa_to_sheet: (rows: unknown[][]) => ({ rows }),
    book_new: (): MockWorkbook => ({ SheetNames: [], Sheets: {} }),
    book_append_sheet: (book: MockWorkbook, sheet: unknown, name: string) => {
      book.SheetNames.push(name);
      book.Sheets[name] = sheet;
    },
  },
  write: xlsxWrite,
}));

const columns: ExcelColumn[] = [
  { prop: "name", label: "姓名" },
  { prop: "amount", label: "金额" },
];

const data = [
  { name: "张三", amount: 12 },
  { name: "李四", amount: 30 },
];

/** 组件声明的 props */
type ExportButtonProps = Partial<{
  columns: ExcelColumn[];
  data: Array<Record<string, unknown>>;
  filename: string;
  text: string;
  type: "default" | "primary" | "success" | "warning" | "danger" | "info" | "csv" | "xlsx";
  format: "csv" | "xlsx";
  sheetName: string;
  size: "large" | "default" | "small";
  disabled: boolean;
}>;

const wrappers: Array<{ unmount: () => void }> = [];

/** jsdom 里 URL.createObjectURL 不存在（setup.ts 补了，这里换成可断言的桩） */
const createObjectURL = vi.fn((_obj: Blob | MediaSource) => "blob:mock-url");
const revokeObjectURL = vi.fn((_url: string) => undefined);
const originalCreateObjectURL = window.URL.createObjectURL;
const originalRevokeObjectURL = window.URL.revokeObjectURL;

/** jsdom 未实现 <a download> 的点击导航，记下被点的那个 a 元素即可 */
let clickedAnchor: HTMLAnchorElement | null = null;
const originalAnchorClick = HTMLAnchorElement.prototype.click;

/**
 * ★ 组件里的日期戳用的是**本地日期**（getFullYear/getMonth/getDate），
 *   不是 toISOString() 的 UTC 日期 —— 东八区凌晨导出时文件名日期会差一天。
 *
 *   为了让「本地日期 ≠ UTC 日期」这件事在任何机器上都成立（CI 可能在 UTC 时区跑），
 *   这里把整个测试进程的时区固定成 Asia/Shanghai（UTC+8）。
 */
process.env.TZ = "Asia/Shanghai";

/** 本地日期（与组件里拼日期戳的方式一致） */
function localDateString(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

/** 统一的挂载入口：挂到 document.body，登记以便卸载 */
function mountButton(props: ExportButtonProps = {}) {
  const wrapper = mount(ExcelExportButton, {
    props: { columns, data, ...props },
    global: { plugins: [ElementPlus] },
    attachTo: document.body,
  });
  wrappers.push(wrapper);
  return wrapper;
}

/** 点一下导出按钮，并等异步导出跑完 */
async function clickExport(wrapper: ReturnType<typeof mountButton>) {
  await wrapper.find("button").trigger("click");
  await flushPromises();
}

/** 取出本次下载的 Blob */
function downloadedBlob(): Blob {
  expect(createObjectURL).toHaveBeenCalled();
  return createObjectURL.mock.calls[0][0] as Blob;
}

/** 取出本次下载的 Blob 文本（CSV 用） */
async function downloadedText(): Promise<string> {
  return await downloadedBlob().text();
}

beforeEach(() => {
  createObjectURL.mockClear();
  revokeObjectURL.mockClear();
  xlsxWrite.mockClear();
  xlsxWrite.mockImplementation(() => new Uint8Array([1, 2, 3]));
  window.URL.createObjectURL = createObjectURL;
  window.URL.revokeObjectURL = revokeObjectURL;
  clickedAnchor = null;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    clickedAnchor = this;
  };
});

afterEach(() => {
  wrappers.forEach((wrapper) => wrapper.unmount());
  wrappers.length = 0;
  document.body.innerHTML = "";
  window.URL.createObjectURL = originalCreateObjectURL;
  window.URL.revokeObjectURL = originalRevokeObjectURL;
  HTMLAnchorElement.prototype.click = originalAnchorClick;
});

describe("ExcelExportButton —— 基本渲染", () => {
  it("默认文案是「导出」", () => {
    expect(mountButton().find("button").text()).toContain("导出");
  });

  it("自定义 text 生效", () => {
    expect(mountButton({ text: "导出用户" }).find("button").text()).toContain("导出用户");
  });

  it("有数据时按钮可点", () => {
    const button = mountButton().find("button");
    expect(button.attributes("disabled")).toBeUndefined();
  });

  it("★ 没有数据时按钮禁用", () => {
    const button = mountButton({ data: [] }).find("button");
    expect(button.attributes("disabled")).toBeDefined();
  });

  it("disabled prop 为 true 时按钮禁用", () => {
    const button = mountButton({ disabled: true }).find("button");
    expect(button.attributes("disabled")).toBeDefined();
  });
});

describe("ExcelExportButton —— type 与 format 的兼容", () => {
  it("★ 默认走 xlsx 分支（会动态加载 xlsx 库）", async () => {
    await clickExport(mountButton());
    expect(xlsxWrite).toHaveBeenCalledTimes(1);
    expect(xlsxWrite.mock.calls[0][1]).toMatchObject({ bookType: "xlsx" });
  });

  it("★ format='csv' 走 CSV 分支（不会碰 xlsx 库）", async () => {
    await clickExport(mountButton({ format: "csv" }));
    expect(xlsxWrite).not.toHaveBeenCalled();
    expect(downloadedBlob().type).toContain("text/csv");
  });

  it("★ type='csv'（历史写法）同样走 CSV 分支", async () => {
    await clickExport(mountButton({ type: "csv" }));
    expect(xlsxWrite).not.toHaveBeenCalled();
    expect(downloadedBlob().type).toContain("text/csv");
  });

  it("★ type='xlsx' 走 xlsx 分支", async () => {
    await clickExport(mountButton({ type: "xlsx" }));
    expect(xlsxWrite).toHaveBeenCalledTimes(1);
  });

  it("★ type 是导出格式时，优先级高于 format", async () => {
    // type='csv' + format='xlsx' → 听 type 的
    await clickExport(mountButton({ type: "csv", format: "xlsx" }));
    expect(downloadedBlob().type).toContain("text/csv");

    createObjectURL.mockClear();
    xlsxWrite.mockClear();

    // type='xlsx' + format='csv' → 还是听 type 的
    await clickExport(mountButton({ type: "xlsx", format: "csv" }));
    expect(xlsxWrite).toHaveBeenCalledTimes(1);
  });

  it("type 是普通按钮类型时，仍然按 format 决定导出格式", async () => {
    await clickExport(mountButton({ type: "primary", format: "csv" }));
    expect(downloadedBlob().type).toContain("text/csv");
  });

  it("★ type='primary' 仍然是按钮类型（class 是 el-button--primary）", () => {
    const button = mountButton({ type: "primary" }).find("button");
    expect(button.classes()).toContain("el-button--primary");
  });

  it("★ type='csv' 时按钮类型退回 default（不会出现 el-button--csv 这种非法 class）", () => {
    const button = mountButton({ type: "csv" }).find("button");
    expect(button.classes()).not.toContain("el-button--csv");
    expect(button.classes()).toContain("el-button--default");
  });

  it("type='xlsx' 时按钮类型也退回 default", () => {
    const button = mountButton({ type: "xlsx" }).find("button");
    expect(button.classes()).not.toContain("el-button--xlsx");
    expect(button.classes()).toContain("el-button--default");
  });
});

describe("ExcelExportButton —— CSV 内容", () => {
  it("★ 首行是表头", async () => {
    await clickExport(mountButton({ format: "csv" }));
    const lines = (await downloadedText()).split("\r\n");
    expect(lines[0]).toBe("姓名,金额");
  });

  it("★ 表头之后是数据行", async () => {
    await clickExport(mountButton({ format: "csv" }));
    const lines = (await downloadedText()).split("\r\n");
    expect(lines[1]).toBe("张三,12");
    expect(lines[2]).toBe("李四,30");
  });

  it("行之间用 \\r\\n 分隔（Excel 友好）", async () => {
    await clickExport(mountButton({ format: "csv" }));
    const text = await downloadedText();
    expect(text).toContain("张三,12\r\n李四,30");
  });

  it("列没有 label 时用 prop 当表头", async () => {
    await clickExport(
      mountButton({ format: "csv", columns: [{ prop: "name" } as ExcelColumn], data: [{ name: "张三" }] })
    );
    expect((await downloadedText()).split("\r\n")[0]).toBe("name");
  });

  it("★ 没有 prop 的列不导出", async () => {
    await clickExport(
      mountButton({
        format: "csv",
        columns: [{ prop: "name", label: "姓名" }, { label: "没有 prop" } as ExcelColumn],
        data: [{ name: "张三" }],
      })
    );
    const lines = (await downloadedText()).split("\r\n");
    expect(lines[0]).toBe("姓名");
    expect(lines[1]).toBe("张三");
  });

  it("★ 值里含逗号时整格用双引号包起来", async () => {
    await clickExport(
      mountButton({
        format: "csv",
        columns: [{ prop: "name", label: "姓名" }],
        data: [{ name: "张,三" }],
      })
    );
    expect(await downloadedText()).toContain('"张,三"');
  });

  it("★ 值里含双引号时双写转义", async () => {
    await clickExport(
      mountButton({
        format: "csv",
        columns: [{ prop: "name", label: "姓名" }],
        data: [{ name: '他说"你好"' }],
      })
    );
    expect(await downloadedText()).toContain('"他说""你好""');
  });

  it("★ 值里含换行时整格用双引号包起来", async () => {
    await clickExport(
      mountButton({
        format: "csv",
        columns: [{ prop: "name", label: "姓名" }],
        data: [{ name: "第一行\n第二行" }],
      })
    );
    expect(await downloadedText()).toContain('"第一行\n第二行"');
  });

  it("null / undefined 导出成空串而不是 'null' / 'undefined'", async () => {
    await clickExport(
      mountButton({
        format: "csv",
        columns: [{ prop: "name", label: "姓名" }],
        data: [{ name: null }],
      })
    );
    const text = await downloadedText();
    expect(text).not.toContain("null");
    expect(text).not.toContain("undefined");
    expect(text.split("\r\n")[1]).toBe("");
  });

  it("对象值导出成 JSON 字符串", async () => {
    await clickExport(
      mountButton({
        format: "csv",
        columns: [{ prop: "tags", label: "标签" }],
        data: [{ tags: { a: 1 } }],
      })
    );
    expect(await downloadedText()).toContain('"{""a"":1}"');
  });

  it("formatter 优先于原始值", async () => {
    await clickExport(
      mountButton({
        format: "csv",
        columns: [
          {
            prop: "status",
            label: "状态",
            formatter: (row: Record<string, unknown>, value: unknown) =>
              value === 1 ? "启用" : "停用",
          },
        ],
        data: [{ status: 1 }],
      })
    );
    expect((await downloadedText()).split("\r\n")[1]).toBe("启用");
  });
});

describe("ExcelExportButton —— CSV 公式注入防护", () => {
  /** 以 = 开头的值，Excel 打开会当成公式执行，必须降级成纯文本 */
  it("★ 值以 = 开头时前置单引号", async () => {
    await clickExport(
      mountButton({
        format: "csv",
        columns: [{ prop: "name", label: "姓名" }],
        data: [{ name: "=1+1" }],
      })
    );
    expect(await downloadedText()).toContain("'=1+1");
  });

  it("★ 值以 + 开头时前置单引号", async () => {
    await clickExport(
      mountButton({
        format: "csv",
        columns: [{ prop: "name", label: "姓名" }],
        data: [{ name: "+123456" }],
      })
    );
    expect(await downloadedText()).toContain("'+123456");
  });

  it("★ 值以 - 开头时前置单引号", async () => {
    await clickExport(
      mountButton({
        format: "csv",
        columns: [{ prop: "name", label: "姓名" }],
        data: [{ name: "-100" }],
      })
    );
    expect(await downloadedText()).toContain("'-100");
  });

  it("★ 值以 @ 开头时前置单引号", async () => {
    await clickExport(
      mountButton({
        format: "csv",
        columns: [{ prop: "name", label: "姓名" }],
        data: [{ name: "@SUM(A1)" }],
      })
    );
    expect(await downloadedText()).toContain("'@SUM(A1)");
  });

  it("★ 值以制表符开头时同样被降级", async () => {
    await clickExport(
      mountButton({
        format: "csv",
        columns: [{ prop: "name", label: "姓名" }],
        data: [{ name: "\t=1+1" }],
      })
    );
    expect(await downloadedText()).toContain("'\t=1+1");
  });

  it("★ 普通值不会被多加单引号", async () => {
    await clickExport(
      mountButton({
        format: "csv",
        columns: [{ prop: "name", label: "姓名" }],
        data: [{ name: "张三" }],
      })
    );
    const text = await downloadedText();
    expect(text).toContain("张三");
    expect(text).not.toContain("'张三");
  });

  it("★ 特殊字符不在开头时不加单引号", async () => {
    await clickExport(
      mountButton({
        format: "csv",
        columns: [{ prop: "name", label: "姓名" }],
        data: [{ name: "a=b" }],
      })
    );
    const text = await downloadedText();
    expect(text).toContain("a=b");
    expect(text).not.toContain("'a=b");
  });

  it("★ 表头同样受保护", async () => {
    await clickExport(
      mountButton({
        format: "csv",
        columns: [{ prop: "name", label: "=cmd|' /c calc'!A1" }],
        data: [{ name: "张三" }],
      })
    );
    expect(await downloadedText()).toContain("'=cmd|' /c calc'!A1");
  });
});

describe("ExcelExportButton —— 没有可导出列时的兜底", () => {
  it("★ CSV 分支：列都没有 prop 时不下载，并弹出错误提示", async () => {
    // 以前 CSV 分支会静默产出一个只有空表头行的垃圾文件，xlsx 分支却会报错 ——
    // 同一个输入两种格式行为不一致。
    const errorSpy = vi.spyOn(ElMessage, "error");
    await clickExport(
      mountButton({
        format: "csv",
        columns: [{ label: "只有 label 没有 prop" } as ExcelColumn],
        data: [{ name: "张三" }],
      })
    );
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(String(errorSpy.mock.calls[0][0])).toContain("没有可导出的列");
    errorSpy.mockRestore();
  });

  it("★ xlsx 分支同样拦下来（两种格式行为一致）", async () => {
    const errorSpy = vi.spyOn(ElMessage, "error");
    await clickExport(mountButton({ columns: [{ label: "没有 prop" } as ExcelColumn] }));
    expect(xlsxWrite).not.toHaveBeenCalled();
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(String(errorSpy.mock.calls[0][0])).toContain("没有可导出的列");
    errorSpy.mockRestore();
  });

  it("★ 只要有一列带 prop 就能正常导出", async () => {
    await clickExport(
      mountButton({
        format: "csv",
        columns: [
          { label: "没有 prop" } as ExcelColumn,
          { prop: "name", label: "姓名" },
        ],
        data: [{ name: "张三" }],
      })
    );
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect((await downloadedText()).split("\r\n")[0]).toBe("姓名");
  });
});

describe("ExcelExportButton —— 下载与文件名", () => {
  it("★ CSV 文件名带日期戳，且补上 .csv 扩展名", async () => {
    await clickExport(mountButton({ format: "csv", filename: "用户列表" }));
    expect(clickedAnchor?.download).toBe(`用户列表_${localDateString(new Date())}.csv`);
  });

  it("★ xlsx 文件名带日期戳，且补上 .xlsx 扩展名", async () => {
    await clickExport(mountButton({ filename: "用户列表" }));
    expect(clickedAnchor?.download).toBe(`用户列表_${localDateString(new Date())}.xlsx`);
  });

  it("★ 日期戳用的是本地日期，不是 UTC 日期", async () => {
    // 只 fake Date，setTimeout 等保持真实 —— 否则 flushPromises 会被 fake timer 卡死
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      // 本地时间 2026-03-05 00:30；在 UTC+8 下这一刻的 UTC 日期还是 03-04，
      // 两种实现会给出不同的文件名，正好能把「退回 toISOString」的回归抓住。
      const fixed = new Date(2026, 2, 5, 0, 30, 0);
      expect(fixed.getTimezoneOffset()).toBe(-480); // 确认时区确实是 UTC+8
      expect(fixed.toISOString().slice(0, 10)).toBe("2026-03-04");
      vi.setSystemTime(fixed);

      await clickExport(mountButton({ format: "csv", filename: "用户列表" }));

      expect(clickedAnchor?.download).toBe("用户列表_2026-03-05.csv");
      expect(clickedAnchor?.download).not.toContain("2026-03-04");
    } finally {
      vi.useRealTimers();
    }
  });

  it("★ 下载完会 revokeObjectURL（不释放就是内存泄漏）", async () => {
    await clickExport(mountButton({ format: "csv" }));
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:mock-url");
  });

  it("下载链接用完就从 DOM 里移除", async () => {
    await clickExport(mountButton({ format: "csv" }));
    expect(document.querySelectorAll("a").length).toBe(0);
  });

  it("★ 没有数据时点击不触发任何下载", async () => {
    await clickExport(mountButton({ format: "csv", data: [] }));
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(xlsxWrite).not.toHaveBeenCalled();
  });

  it("★ 导出失败时提示「导出失败：xxx」而不是静默失败", async () => {
    const errorSpy = vi.spyOn(ElMessage, "error");
    xlsxWrite.mockImplementationOnce(() => {
      throw new Error("磁盘满了");
    });

    await clickExport(mountButton());

    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(String(errorSpy.mock.calls[0][0])).toContain("导出失败：磁盘满了");
    errorSpy.mockRestore();
  });
});
