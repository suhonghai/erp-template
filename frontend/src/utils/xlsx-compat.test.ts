import { describe, it, expect, beforeEach, vi } from "vitest";
import ExcelJS from "exceljs";
import { exportToExcel, parseExcelFile, downloadImportTemplate } from "@/utils/xlsx";

/**
 * ★ exceljs 真实链路的回归测试
 *
 *   为什么要单独一份：`xlsx.test.ts` 与两个组件测试里的第三方库都是 **mock 掉的**
 *   （它们锁的是「表头识别 / 列映射 / 类型转换」这些纯逻辑），
 *   所以「exceljs 真的能写、真的能读回来」这件事没有任何用例覆盖。
 *   这一份专门跑**真实 exceljs**：导出 → 读回来、解析 xlsx / csv、日期与空单元格。
 *
 *   ★ 库从 SheetJS(`xlsx`) 换成 exceljs 之后，下面这些断言就是新契约：
 *     - 单元格一律读成字符串（对应 SheetJS 的 raw:false）
 *     - 日期读成 "YYYY-MM-DD" / "YYYY-MM-DD HH:mm:ss"（UTC 基准，东八区不偏移）
 *     - 每行补齐到整张表的最大列数（缺列补空串）
 */
describe("xlsx-compat：exceljs 真实链路", () => {
  beforeEach(() => {
    (window.URL as any).createObjectURL = vi.fn(() => "blob:mock");
    (window.URL as any).revokeObjectURL = vi.fn();
    HTMLAnchorElement.prototype.click = vi.fn();
  });

  /** 取出最近一次导出的 Blob */
  const lastBlob = (): Blob =>
    (window.URL.createObjectURL as any).mock.calls[0][0] as Blob;

  it("导出后能用 exceljs 读回来，数据一致", async () => {
    await exportToExcel({
      filename: "用户",
      columns: [
        { prop: "name", label: "姓名" },
        { prop: "age", label: "年龄" },
        { prop: "enabled", label: "启用" },
      ],
      data: [
        { name: "张三", age: 30, enabled: true },
        { name: "李四", age: 12.5, enabled: false },
      ],
    });
    const bytes = new Uint8Array(await lastBlob().arrayBuffer());
    expect(bytes.length).toBeGreaterThan(1000);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes.buffer as ArrayBuffer);
    const sheet = workbook.worksheets[0];
    expect(sheet.name).toBe("数据");

    const rows: unknown[][] = [];
    sheet.eachRow((row) => rows.push((row.values as unknown[]).slice(1)));
    expect(rows[0]).toEqual(["姓名", "年龄", "启用"]);
    expect(rows[1][0]).toBe("张三");
    expect(rows[1][1]).toBe(30);
    expect(rows[1][2]).toBe(true);
  });

  it("解析 xlsx：数字转字符串，空单元格补空串", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Sheet1");
    sheet.addRow(["姓名", "年龄", "备注"]);
    sheet.addRow(["张三", 30, null]);
    sheet.addRow(["李四", 12.5, "备注一"]);
    const buffer = await workbook.xlsx.writeBuffer();

    const rows = await parseExcelFile(new File([buffer], "数据.xlsx"));
    expect(rows[0]).toEqual(["姓名", "年龄", "备注"]);
    expect(rows[1]).toEqual(["张三", "30", ""]);
    expect(rows[2]).toEqual(["李四", "12.5", "备注一"]);
  });

  it("解析 CSV：带 BOM、引号转义、含分隔符的字段", async () => {
    const file = new File(
      ['﻿姓名,年龄,备注\n张三,30,"含,逗号"\n'],
      "a.csv"
    );
    const rows = await parseExcelFile(file);
    expect(rows[0]).toEqual(["姓名", "年龄", "备注"]);
    expect(rows[1]).toEqual(["张三", "30", "含,逗号"]);
  });

  it("解析日期：UTC 基准，不会被东八区偏移", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Sheet1");
    sheet.addRow(["日期"]);
    sheet.addRow([new Date(Date.UTC(2026, 0, 1))]);
    sheet.addRow([new Date(Date.UTC(2026, 0, 1, 10, 30, 0))]);
    const buffer = await workbook.xlsx.writeBuffer();

    const rows = await parseExcelFile(new File([buffer], "d.xlsx"));
    expect(rows[1]).toEqual(["2026-01-01"]);
    expect(rows[2]).toEqual(["2026-01-01 10:30:00"]);
  });

  it("导入模板：表头 + 示例行，工作表名是「导入模板」", async () => {
    await downloadImportTemplate({
      filename: "模板",
      columns: [
        { prop: "name", label: "姓名", type: "string" },
        { prop: "age", label: "年龄", type: "int" },
      ],
    });
    const bytes = new Uint8Array(await lastBlob().arrayBuffer());
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes.buffer as ArrayBuffer);
    const sheet = workbook.worksheets[0];
    expect(sheet.name).toBe("导入模板");

    const rows: unknown[][] = [];
    sheet.eachRow((row) => rows.push((row.values as unknown[]).slice(1)));
    expect(rows[0]).toEqual(["姓名", "年龄"]);
    expect(rows[1][0]).toBe("");
    expect(rows[1][1]).toBe(1);
  });

  it(".xls 给明确报错（exceljs 不支持旧版 BIFF）", async () => {
    await expect(parseExcelFile(new File(["x"], "old.xls"))).rejects.toThrow(
      "暂不支持 .xls"
    );
  });
});
