import { describe, it, expect } from "vitest";
import * as ElementPlusIcons from "@element-plus/icons-vue";
import { ICON_OPTIONS, faToElIcon } from "@/utils/icons";
import erpPlugin from "@/utils/icons";
import fs from "node:fs";
import path from "node:path";

/**
 * ★ 回归测试：faToElIcon 映射表
 *
 *   映射表写错一个名字，页面上就是「图标空白」—— 编译期不报错、运行时无提示，
 *   只能靠肉眼发现。这里从**真实已安装的 @element-plus/icons-vue** 里读图标清单来比对，
 *   任何指向不存在图标的映射都会立刻被抓出来（比如 shield → Shield 这种）。
 *
 *   ★ 映射表没有导出，所以这里用正则从源码里把表读出来 ——
 *     这样新增映射后无需改测试，测试自动覆盖到新条目。
 */

/** 真实存在的 Element Plus 图标名集合 */
const realIconNames = new Set(Object.keys(ElementPlusIcons));

/** 从 erp.ts 源码里解析出 iconMap 的 key → value */
function readIconMap(): Record<string, string> {
  const source = fs.readFileSync(
    path.resolve(__dirname, "./icons.ts"),
    "utf-8"
  );
  const start = source.indexOf("const iconMap");
  expect(start, "erp.ts 里应存在 iconMap").toBeGreaterThan(-1);

  const end = source.indexOf("};", start);
  const body = source.slice(start, end);

  const map: Record<string, string> = {};
  const re = /^\s*(?:"([^"]+)"|([A-Za-z_$][\w$]*))\s*:\s*"([^"]+)"/gm;
  let match: RegExpExecArray | null;
  while ((match = re.exec(body)) !== null) {
    const key = match[1] ?? match[2];
    map[key] = match[3];
  }
  return map;
}

const iconMap = readIconMap();

describe("erp.faToElIcon —— 映射表里的每个值都是 Element Plus 真实存在的图标", () => {
  it("映射表解析得出来且不为空", () => {
    expect(Object.keys(iconMap).length).toBeGreaterThan(50);
  });

  it("★ 所有映射值都是真实存在的 EP 图标名", () => {
    const bad = Object.entries(iconMap)
      .filter(([, value]) => !realIconNames.has(value))
      .map(([key, value]) => `${key} → ${value}`);
    expect(
      bad,
      `以下映射指向 Element Plus 不存在的图标（页面上会显示空白）：\n${bad.join("\n")}`
    ).toEqual([]);
  });

  it("★ 所有映射值都能作为组件被渲染（不只是名字存在）", () => {
    Object.entries(iconMap).forEach(([key, value]) => {
      const component = (ElementPlusIcons as any)[value];
      expect(component, `${key} → ${value} 应是可用的组件`).toBeTruthy();
      // EP 图标组件要么是函数式组件（render 函数），要么是带 render 的对象
      const renderable =
        typeof component === "function" ||
        (typeof component === "object" && component !== null);
      expect(renderable, `${key} → ${value} 应可渲染`).toBe(true);
    });
  });

  it("映射表的 key 不重复（避免后者静默覆盖前者）", () => {
    const source = fs.readFileSync(path.resolve(__dirname, "./icons.ts"), "utf-8");
    const start = source.indexOf("const iconMap");
    const body = source.slice(start, source.indexOf("};", start));
    const keys = Array.from(
      body.matchAll(/^\s*(?:"([^"]+)"|([A-Za-z_$][\w$]*))\s*:\s*"([^"]+)"/gm)
    ).map((m) => m[1] ?? m[2]);
    const duplicated = keys.filter((k, i) => keys.indexOf(k) !== i);
    expect(duplicated, `重复的 key：${duplicated.join(", ")}`).toEqual([]);
  });
});

describe("erp.faToElIcon —— 转换行为", () => {
  it("字符串输入直接查表", () => {
    expect(faToElIcon("user")).toBe("User");
    expect(faToElIcon("shield")).toBe("Lock");
    expect(faToElIcon("shopping-cart")).toBe("ShoppingCart");
  });

  it("数组输入取第二段（FontAwesome 的 [前缀, 名字] 写法）", () => {
    expect(faToElIcon(["fas", "user"])).toBe("User");
    expect(faToElIcon(["fas", "shield"])).toBe("Lock");
  });

  it("★ 查不到时回落到默认图标（More），不能返回 undefined", () => {
    expect(faToElIcon("this-icon-does-not-exist")).toBe("More");
    expect(faToElIcon("")).toBe("More");
    expect(faToElIcon([] as any)).toBe("More");
    expect(faToElIcon(undefined as any)).toBe("More");
    expect(faToElIcon(null as any)).toBe("More");
  });

  it("★ 任何输入都不会返回不存在的图标名", () => {
    const inputs = [
      ...Object.keys(iconMap),
      "unknown-icon",
      "",
      "USERNAME",
    ];
    inputs.forEach((input) => {
      const result = faToElIcon(input);
      expect(
        realIconNames.has(result),
        `faToElIcon("${input}") 返回了不存在的图标 "${result}"`
      ).toBe(true);
    });
  });
});

describe("erp.ICON_OPTIONS —— 图标选择器的可选清单", () => {
  it("清单非空且每项都有 中文名 / 英文名 / 可渲染的图标", () => {
    expect(ICON_OPTIONS.length).toBeGreaterThan(30);
    ICON_OPTIONS.forEach((item) => {
      expect(item.name, "name 不能为空").toBeTruthy();
      expect(item.label, `${item.name} 缺中文名`).toBeTruthy();
      expect(
        realIconNames.has(item.elIcon),
        `${item.name} → ${item.elIcon} 不是真实存在的 EP 图标`
      ).toBe(true);
    });
  });

  it("★ 清单里的 name 必须都在 iconMap 里（否则存库后侧边栏画不出图标）", () => {
    const missing = ICON_OPTIONS.filter((item) => !(item.name in iconMap)).map(
      (item) => item.name
    );
    expect(
      missing,
      `以下可选图标没在 iconMap 里注册，选中后会静默变成默认图标：${missing.join(", ")}`
    ).toEqual([]);
  });

  it("清单里 name 不重复（且不包含 default 兜底项）", () => {
    const names = ICON_OPTIONS.map((item) => item.name);
    const dup = names.filter((n, i) => names.indexOf(n) !== i);
    expect(dup).toEqual([]);
    expect(names).not.toContain("default");
  });

  it("清单里的 elIcon 与 faToElIcon(name) 一致（选择器预览 == 侧边栏渲染）", () => {
    const mismatched = ICON_OPTIONS.filter(
      (item) => faToElIcon(item.name) !== item.elIcon
    ).map((item) => item.name);
    expect(mismatched).toEqual([]);
  });

  it("★ 覆盖 ERP 常见业务菜单（商品 / 订单 / 财务 / 库存 / 报表 / 系统管理…）", () => {
    expect(ICON_OPTIONS.length).toBeGreaterThanOrEqual(100);
    const labels = ICON_OPTIONS.map((item) => item.label);
    [
      "商品",
      "订单",
      "财务",
      "采购",
      "发票",
      "客户",
      "供应商",
      "仓库",
      "库存",
      "物流",
      "报表",
      "数据看板",
      "部门",
      "岗位",
      "字典",
      "日志",
      "定时任务",
    ].forEach((label) => {
      expect(labels, `可选图标应有「${label}」`).toContain(label);
    });
  });
});

describe("erp.install —— $erp 全局工具", () => {
  it("把 $erp 挂到 app.config.globalProperties", () => {
    const app = { config: { globalProperties: {} as any } } as any;
    erpPlugin.install(app);
    expect(app.config.globalProperties.$erp).toBeTruthy();
    expect(typeof app.config.globalProperties.$erp.message).toBe("function");
    expect(typeof app.config.globalProperties.$erp.confirm).toBe("function");
    expect(typeof app.config.globalProperties.$erp.loading).toBe("function");
  });

  it("$erp.title / $erp.accessToken 是响应式读取的", () => {
    const app = { config: { globalProperties: {} as any } } as any;
    erpPlugin.install(app);
    const erp = app.config.globalProperties.$erp;
    expect(typeof erp.title).toBe("string");
    expect(erp.accessToken).toBeNull();
  });

  it("$erp.message 空消息不弹提示", () => {
    const app = { config: { globalProperties: {} as any } } as any;
    erpPlugin.install(app);
    const erp = app.config.globalProperties.$erp;
    expect(erp.message("")).toBeUndefined();
  });
});
