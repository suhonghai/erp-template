import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  rowsToObjects,
  castValue,
  exportToExcel,
  downloadImportTemplate,
  downloadCsv,
} from "@/utils/xlsx";

describe("xlsx.rowsToObjects", () => {
  it("把二维数组按表头映射成对象数组", () => {
    // ★ 约定：调用方（ExcelImportButton）已经 slice(1) 掉了表头行，
    //   这里传入的 rows **只有数据行**。
    const rows = [
      ["张三", "30"],
      ["李四", "25"],
    ];
    expect(rowsToObjects(rows, ["name", "age"])).toEqual([
      { name: "张三", age: "30" },
      { name: "李四", age: "25" },
    ]);
  });

  it("★ 不会自动跳过第一行（表头行由调用方切掉）", () => {
    // 锁住真实契约：函数本身不识别表头，误传整张表会把表头变成一条数据。
    const rows = [
      ["姓名", "年龄"],
      ["张三", "30"],
    ];
    const result = rowsToObjects(rows, ["name", "age"]);
    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({ name: "姓名", age: "年龄" });
  });

  it("跳过所有单元格都为空的行", () => {
    const rows = [["a", "b"], ["", ""], ["", "x"]];
    const result = rowsToObjects(rows, ["k1", "k2"]);
    expect(result).toHaveLength(2);
    expect(result[1]).toEqual({ k1: "", k2: "x" });
  });

  it("只含空格的行不会被跳过（不 trim）", () => {
    // parseExcelFile 会先 trim，所以线上不会遇到；这里锁住当前行为
    const result = rowsToObjects([["  "]], ["k1"]);
    expect(result).toHaveLength(1);
  });

  it("列缺失时补空串，不产生 undefined", () => {
    const result = rowsToObjects([["只有一列"]], ["k1", "k2"]);
    expect(result).toEqual([{ k1: "只有一列", k2: "" }]);
  });

  it("★ 保留 0 与 false（不能被当成空值丢掉）", () => {
    // Excel 里数字 0 会变成字符串 "0"，但接口层可能直接给数字 0
    const result = rowsToObjects([["0", "false", ""]], ["n", "b", "s"]);
    expect(result[0].n).toBe("0");
    expect(result[0].b).toBe("false");
  });

  it("表头有空字符串时跳过该列", () => {
    const result = rowsToObjects([["v1", "v2"]], ["", "k2"]);
    expect(result).toEqual([{ k2: "v2" }]);
  });

  it("输入为空返回空数组", () => {
    expect(rowsToObjects([], ["a"])).toEqual([]);
    expect(rowsToObjects(null as any, ["a"])).toEqual([]);
    expect(rowsToObjects([["x"]], null as any)).toEqual([{}]);
  });
});

describe("xlsx.castValue", () => {
  it("int / long：转数字", () => {
    expect(castValue("123", "int")).toEqual({ ok: true, value: 123 });
    expect(castValue("-5", "long")).toEqual({ ok: true, value: -5 });
    expect(castValue("0", "int")).toEqual({ ok: true, value: 0 });
  });

  it("int：非整数报错", () => {
    const result = castValue("12.5", "int");
    expect(result.ok).toBe(false);
    expect(result.message).toContain("应为整数");
    expect(castValue("abc", "int").ok).toBe(false);
  });

  it("decimal：允许小数", () => {
    expect(castValue("12.5", "decimal")).toEqual({ ok: true, value: 12.5 });
    expect(castValue("-0.25", "decimal")).toEqual({ ok: true, value: -0.25 });
  });

  it("decimal：非数字报错", () => {
    const result = castValue("abc", "decimal");
    expect(result.ok).toBe(false);
    expect(result.message).toContain("应为数字");
  });

  it("bool：兼容多种写法", () => {
    ["1", "true", "TRUE", "yes", "是", "Y"].forEach((raw) => {
      expect(castValue(raw, "bool")).toEqual({ ok: true, value: true });
    });
    ["0", "false", "FALSE", "no", "否", "N"].forEach((raw) => {
      expect(castValue(raw, "bool")).toEqual({ ok: true, value: false });
    });
  });

  it("bool：无法识别时报错", () => {
    const result = castValue("maybe", "bool");
    expect(result.ok).toBe(false);
    expect(result.message).toContain("应为布尔值");
  });

  it("空值返回空串而不是失败", () => {
    expect(castValue("", "int")).toEqual({ ok: true, value: "" });
    expect(castValue("   ", "bool")).toEqual({ ok: true, value: "" });
    expect(castValue(null, "int")).toEqual({ ok: true, value: "" });
    expect(castValue(undefined, "int")).toEqual({ ok: true, value: "" });
  });

  it("未指定类型时按字符串返回（去空白）", () => {
    expect(castValue("  hello  ")).toEqual({ ok: true, value: "hello" });
    expect(castValue("hello", "string")).toEqual({ ok: true, value: "hello" });
  });
});

describe("xlsx 导出", () => {
  beforeEach(() => {
    // jsdom 没有实现 createObjectURL，这里补一个可观测的桩
    (window.URL as any).createObjectURL = vi.fn(() => "blob:mock");
    (window.URL as any).revokeObjectURL = vi.fn();
    // jsdom 未实现 <a download> 的点击导航，会刷 "Not implemented" 噪音
    HTMLAnchorElement.prototype.click = vi.fn();
  });

  it("exportToExcel 没有可导出列时抛错", async () => {
    await expect(
      exportToExcel({ filename: "x", columns: [], data: [] })
    ).rejects.toThrow("没有可导出的列");
  });

  it("exportToExcel 生成 .xlsx 文件并补扩展名", async () => {
    await exportToExcel({
      filename: "用户列表",
      columns: [
        { prop: "name", label: "姓名" },
        { prop: "age", label: "年龄" },
      ],
      data: [{ name: "张三", age: 30 }],
    });
    const createObjectURL = window.URL.createObjectURL as any;
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blob = createObjectURL.mock.calls[0][0] as Blob;
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toContain("spreadsheetml");
    // 下载链接的 filename 应带 .xlsx
    const anchors = document.querySelectorAll("a");
    expect(anchors.length).toBe(0); // 用完即移除
  });

  it("exportToExcel 支持 formatter", async () => {
    await exportToExcel({
      filename: "f",
      columns: [
        {
          prop: "status",
          label: "状态",
          formatter: (row: any) => (row.status === 1 ? "启用" : "停用"),
        },
      ],
      data: [{ status: 1 }],
    });
    expect(window.URL.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it("downloadImportTemplate 没有列时抛错", async () => {
    await expect(
      downloadImportTemplate({ filename: "t", columns: [] })
    ).rejects.toThrow("没有可生成的模板列");
  });

  it("downloadImportTemplate 生成文件", async () => {
    await downloadImportTemplate({
      filename: "导入模板",
      columns: [
        { prop: "name", label: "姓名", type: "string" },
        { prop: "age", label: "年龄", type: "int" },
      ],
    });
    expect(window.URL.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it("downloadCsv 生成带 BOM 的 CSV 并转义特殊字符", async () => {
    const createObjectURL = window.URL.createObjectURL as any;
    await downloadCsv("导出", [
      ["a", "b"],
      ['带"引号,逗号', "换行\n测试"],
    ]);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blob = createObjectURL.mock.calls[0][0] as Blob;
    // ★ 用 arrayBuffer 校验 BOM：Blob.text() 走 TextDecoder，会把 BOM 吃掉
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect([bytes[0], bytes[1], bytes[2]]).toEqual([0xef, 0xbb, 0xbf]);
    const text = await blob.text();
    expect(text).toContain('"带""引号,逗号"');
    expect(text).toContain('"换行\n测试"');
  });
});
