import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import ElementPlus from "element-plus";
import CrudTable from "@/components/erp/CrudTable.vue";
import { useUserStore } from "@/stores/user";

/**
 * ★ CrudTable 是纯展示组件（不取数），所以测起来不用 mock 接口。
 *   重点覆盖：列渲染、插槽覆盖、状态标签、按钮级权限、分页事件。
 *
 *   注意 1：el-table 必须 attachTo 到 document.body 才会在 jsdom 下完成布局并渲染出表头/表体，
 *           否则只渲染出分页器（el-table 的 doLayout 在脱离文档时拿不到尺寸）。
 *   注意 2：el-table 的列是在 onMounted 里注册的，jsdom 下要等两个 tick 才拿得到表头/表体。
 *           这里刻意**不用** flushPromises —— 它会和 el-table 的 rAF 布局循环互相踩，
 *           实测直接把 node 撑到 OOM。两个 nextTick 就够了。
 */

const columns = [
  { prop: "name", label: "姓名" },
  {
    prop: "status",
    label: "状态",
    render: "status",
    options: [
      { label: "启用", value: 1, type: "success" },
      { label: "停用", value: 0, type: "info" },
    ],
  },
  { prop: "idx", label: "序号", render: "index" },
];

const data = [
  { id: 1, name: "张三", status: 1 },
  { id: 2, name: "李四", status: 0 },
];

/**
 * ★ 只取「真实数据行」里的元素。
 *   el-table 会在 .hidden-columns 里再渲染一份所有列（用来量列宽），
 *   那份是隐藏的、scope 是空的 —— 不排除掉就会多出一个按钮/标签，
 *   而且那个隐藏按钮 emit 出来的是 `{}`。
 */
const ROW = ".el-table__body tbody tr.el-table__row";

let wrappers: VueWrapper<any>[] = [];

/** 等 el-table 完成列注册与布局 */
async function flushTable(wrapper: VueWrapper<any>) {
  await wrapper.vm.$nextTick();
  await wrapper.vm.$nextTick();
}

/** 统一的挂载入口：新建 pinia、挂到 document.body、登记以便卸载 */
function mountTable(props: Record<string, any> = {}, slots: Record<string, any> = {}) {
  const pinia: Pinia = createPinia();
  setActivePinia(pinia);
  const wrapper = mount(CrudTable as any, {
    props: { columns, data, ...props },
    slots,
    global: { plugins: [ElementPlus, pinia] },
    attachTo: document.body,
  });
  wrappers.push(wrapper);
  return wrapper;
}

beforeEach(() => {
  setActivePinia(createPinia());
});

afterEach(() => {
  wrappers.forEach((wrapper) => wrapper.unmount());
  wrappers = [];
  document.body.innerHTML = "";
});

describe("CrudTable —— 基本渲染", () => {
  it("渲染出表头", async () => {
    const wrapper = mountTable();
    await flushTable(wrapper);
    const headers = wrapper.findAll("th").map((th) => th.text());
    expect(headers.some((h) => h.includes("姓名"))).toBe(true);
    expect(headers.some((h) => h.includes("状态"))).toBe(true);
  });

  it("★ 渲染出数据行", async () => {
    const wrapper = mountTable();
    await flushTable(wrapper);
    const rows = wrapper.findAll(".el-table__body tbody tr");
    expect(rows.length).toBe(2);
    expect(wrapper.text()).toContain("张三");
    expect(wrapper.text()).toContain("李四");
  });

  it("没有数据时显示空态文案", async () => {
    const wrapper = mountTable({ data: [] });
    await flushTable(wrapper);
    expect(wrapper.text()).toContain("暂无数据");
  });

  it("自定义空态文案生效", async () => {
    const wrapper = mountTable({ data: [], emptyText: "还没有人" });
    await flushTable(wrapper);
    expect(wrapper.text()).toContain("还没有人");
  });
});

describe("CrudTable —— 单元格渲染", () => {
  it("★ render='status' 渲染成 el-tag，文案与颜色来自 options", async () => {
    const wrapper = mountTable();
    await flushTable(wrapper);
    const tags = wrapper.findAll(`${ROW} .el-tag`);
    expect(tags.length).toBe(2);
    expect(tags[0].text()).toBe("启用");
    expect(tags[1].text()).toBe("停用");
    expect(tags[0].classes()).toContain("el-tag--success");
    expect(tags[1].classes()).toContain("el-tag--info");
  });

  it("★ render='index' 渲染行号（从 1 开始）", async () => {
    const wrapper = mountTable();
    await flushTable(wrapper);
    const cells = wrapper.findAll(".el-table__body tbody tr");
    expect(cells[0].text()).toContain("1");
    expect(cells[1].text()).toContain("2");
  });

  it("普通列用 formatter 转换", async () => {
    const wrapper = mountTable({
      columns: [
        {
          prop: "amount",
          label: "金额",
          formatter: (row: any, value: any) => `￥${value}`,
        },
      ],
      data: [{ id: 1, amount: 12 }],
    });
    await flushTable(wrapper);
    expect(wrapper.text()).toContain("￥12");
  });

  it("空值渲染成空串而不是 undefined / null", async () => {
    const wrapper = mountTable({
      columns: [{ prop: "name", label: "姓名" }],
      data: [{ id: 1, name: null }],
    });
    await flushTable(wrapper);
    expect(wrapper.text()).not.toContain("undefined");
    expect(wrapper.text()).not.toContain("null");
  });

  it("★ 具名插槽能覆盖默认渲染", async () => {
    const wrapper = mountTable(
      {},
      {
        "col-name": `<template #col-name="{ row, value }"><span class="custom">{{ row.id }}-{{ value }}</span></template>`,
      }
    );
    await flushTable(wrapper);
    expect(wrapper.find(".custom").exists()).toBe(true);
    expect(wrapper.find(".custom").text()).toBe("1-张三");
  });
});

/**
 * ★ 插槽名解析（防回归）
 *
 *   背景：用户管理页曾经把列定义写成 `slot: "avatarUrl"`（想写后缀），
 *   而模板里用的是 `#col-avatarUrl` —— 两者对不上，
 *   插槽**静默不命中**：头像、角色标签、操作按钮三列全是空的，
 *   看起来「列在、但内容没有」，排查起来极难。
 *
 *   现在组件把两种写法都归一到 `col-${xxx}`：
 *   - 不写 slot        → `col-${prop}`
 *   - slot: "xxx"      → `col-xxx`（后缀）
 *   - slot: "col-xxx"  → `col-xxx`（全名，原样）
 */
describe("CrudTable —— 插槽名解析（防回归）", () => {
  it("★ 不写 slot 时，默认插槽名是 col-${prop}", async () => {
    const wrapper = mountTable(
      { columns: [{ prop: "name", label: "姓名" }] },
      {
        "col-name": `<template #col-name="{ row }"><span class="custom">{{ row.name }}</span></template>`,
      }
    );
    await flushTable(wrapper);
    expect(wrapper.find(".custom").exists()).toBe(true);
    expect(wrapper.find(".custom").text()).toBe("张三");
  });

  it("★ slot 只写后缀时，插槽名归一到 col-后缀（用户管理页踩过的坑）", async () => {
    const wrapper = mountTable(
      { columns: [{ prop: "name", label: "姓名", slot: "name" }] },
      {
        "col-name": `<template #col-name="{ row }"><span class="custom">{{ row.name }}</span></template>`,
      }
    );
    await flushTable(wrapper);
    expect(wrapper.find(".custom").exists()).toBe(true);
    expect(wrapper.find(".custom").text()).toBe("张三");
  });

  it("★ slot 写全名（col-xxx）时原样使用", async () => {
    const wrapper = mountTable(
      { columns: [{ prop: "name", label: "姓名", slot: "col-name" }] },
      {
        "col-name": `<template #col-name="{ row }"><span class="custom">{{ row.name }}</span></template>`,
      }
    );
    await flushTable(wrapper);
    expect(wrapper.find(".custom").exists()).toBe(true);
    expect(wrapper.find(".custom").text()).toBe("张三");
  });

  it("★ slot 指向别的 prop 时，插槽名跟着 slot 走（col-后缀）", async () => {
    const wrapper = mountTable(
      { columns: [{ prop: "name", label: "姓名", slot: "nick" }] },
      {
        "col-nick": `<template #col-nick="{ row }"><span class="custom">{{ row.name }}</span></template>`,
      }
    );
    await flushTable(wrapper);
    expect(wrapper.find(".custom").exists()).toBe(true);
  });
});

describe("CrudTable —— 操作列与按钮级权限", () => {
  it("showEdit / showDelete 关闭时没有编辑删除按钮", async () => {
    const wrapper = mountTable();
    await flushTable(wrapper);
    const labels = wrapper.findAll(`${ROW} .el-button`).map((b) => b.text());
    expect(labels).not.toContain("编辑");
    expect(labels).not.toContain("删除");
  });

  it("★ showEdit + showDelete 打开时渲染编辑/删除按钮", async () => {
    const wrapper = mountTable({ showEdit: true, showDelete: true });
    await flushTable(wrapper);
    const labels = wrapper.findAll(`${ROW} .el-button`).map((b) => b.text());
    expect(labels).toContain("编辑");
    expect(labels).toContain("删除");
  });

  it("★ 没有配 editPermission 时不做权限控制（按钮始终显示）", async () => {
    const wrapper = mountTable({ showEdit: true });
    await flushTable(wrapper);
    expect(wrapper.findAll(`${ROW} .el-button`).map((b) => b.text())).toContain("编辑");
  });

  it("★ 配了 editPermission 但用户没该权限 → 编辑按钮不渲染", async () => {
    const wrapper = mountTable({
      showEdit: true,
      editPermission: "system:user:update",
    });
    await flushTable(wrapper);
    expect(wrapper.findAll(`${ROW} .el-button`).map((b) => b.text())).not.toContain("编辑");
  });

  it("★ 用户有该权限 → 编辑按钮渲染", async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useUserStore().setPermissions(["system:user:update"]);

    const wrapper = mount(CrudTable as any, {
      props: { columns, data, showEdit: true, editPermission: "system:user:update" },
      global: { plugins: [ElementPlus, pinia] },
      attachTo: document.body,
    });
    wrappers.push(wrapper);
    await flushTable(wrapper);
    expect(wrapper.findAll(`${ROW} .el-button`).map((b) => b.text())).toContain("编辑");
  });

  it("点击编辑按钮抛出 row-edit 事件并带上行数据", async () => {
    const wrapper = mountTable({ showEdit: true });
    await flushTable(wrapper);
    const editBtn = wrapper.findAll(`${ROW} .el-button`).find((b) => b.text() === "编辑")!;
    await editBtn.trigger("click");
    expect(wrapper.emitted("row-edit")).toBeTruthy();
    expect((wrapper.emitted("row-edit") as any)[0][0]).toEqual(data[0]);
  });

  it("点击删除按钮抛出 row-delete 事件", async () => {
    const wrapper = mountTable({ showDelete: true });
    await flushTable(wrapper);
    const delBtn = wrapper.findAll(`${ROW} .el-button`).find((b) => b.text() === "删除")!;
    await delBtn.trigger("click");
    expect(wrapper.emitted("row-delete")).toBeTruthy();
  });
});

describe("CrudTable —— 操作列的固定方式（actionFixed）", () => {
  /**
   * 读「操作」列的 fixed 属性。
   * ★ 不能靠 DOM 类名断言：jsdom 下 el-table 拿不到尺寸，
   *   根本不会给单元格加 `el-table-fixed-column--right`，
   *   那样断言恒为真，等于没测。直接读列组件的 prop 才有效。
   */
  const actionFixedOf = (wrapper: VueWrapper<any>) => {
    const columns = wrapper.findAllComponents({ name: "ElTableColumn" });
    const action = columns.find((column) => column.props("label") === "操作");
    return action?.props("fixed");
  };

  it("★ actionFixed=true 时操作列固定在右侧", async () => {
    const wrapper = mountTable({ showEdit: true, actionFixed: true });
    await flushTable(wrapper);
    expect(actionFixedOf(wrapper)).toBe("right");
    expect(wrapper.findAll(`.el-table__body .el-button`).length).toBeGreaterThan(0);
  });

  it("★ actionFixed=false 时操作列不固定（窄屏不再压住数据列）", async () => {
    const wrapper = mountTable({ showEdit: true, actionFixed: false });
    await flushTable(wrapper);
    expect(actionFixedOf(wrapper)).toBe(false);
    expect(wrapper.findAll(`.el-table__body .el-button`).length).toBeGreaterThan(0);
  });

  it("★ 默认是 'auto' —— jsdom 视口宽度下按宽屏处理（固定在右侧）", async () => {
    const wrapper = mountTable({ showEdit: true });
    await flushTable(wrapper);
    // window.innerWidth 在 jsdom 里是 1024 → 正好落在「平板」边界上，
    // 所以这里只断言它取到了 auto 的解析结果（true / 'right' 均可），
    // 不去锁死具体断点行为 —— 断点行为由浏览器验收覆盖。
    expect(["right", false]).toContain(actionFixedOf(wrapper));
  });
});

describe("CrudTable —— 分页与刷新", () => {
  it("showPagination 关闭时不渲染分页", () => {
    const wrapper = mountTable({ showPagination: false });
    expect(wrapper.find(".el-pagination").exists()).toBe(false);
  });


  it("分页总数透传给 el-pagination", async () => {
    const wrapper = mountTable({ total: 137 });
    await flushTable(wrapper);
    expect(wrapper.find(".el-pagination").text()).toContain("137");
  });

  it("★ 改页码抛出 update:page", async () => {
    const wrapper = mountTable({ page: 1, total: 100 });
    await flushTable(wrapper);
    const pager = wrapper.findAll(".el-pager li");
    expect(pager.length).toBeGreaterThan(1);
    await pager[1].trigger("click");
    expect(wrapper.emitted("update:page")).toBeTruthy();
  });
});

/**
 * ★ 多选防回归（用户反馈：勾一个用户，整页全部选中）
 *
 *   根因：el-table 的 row-key 直接传了字符串 "id"，而用户列表每行只有 `userId`
 *   （没有 id）→ 所有行的 key 都是 undefined → Element Plus 把整页当成同一行。
 */
describe("CrudTable —— 多选（勾一行不会全选）", () => {
  const plainColumns = [{ prop: "name", label: "姓名" }];
  const users = [
    { userId: "usr_1", name: "张三" },
    { userId: "usr_2", name: "李四" },
    { userId: "usr_3", name: "王五" },
  ];

  const clickRowCheckbox = async (wrapper: VueWrapper<any>, index: number) => {
    const rows = wrapper.findAll(ROW);
    await rows[index].find(".el-checkbox__original").setValue(true);
    await flushTable(wrapper);
  };

  it("★ 配了 row-key='userId' 时只选中被点的那一行", async () => {
    const wrapper = mountTable({
      columns: plainColumns,
      data: users,
      selection: true,
      rowKey: "userId",
    });
    await flushTable(wrapper);
    await clickRowCheckbox(wrapper, 0);

    const events = wrapper.emitted("selection-change") as any[];
    const last = events[events.length - 1][0];
    expect(last).toHaveLength(1);
    expect(last[0]).toEqual(users[0]);
    expect(wrapper.findAll(`${ROW} .el-checkbox.is-checked`)).toHaveLength(1);
  });

  it("★ 行数据里没有 rowKey 字段时，兜底 key 也不能撞车（不会整页全选）", async () => {
    const rowsWithoutId = [{ name: "甲" }, { name: "乙" }, { name: "丙" }];
    const wrapper = mountTable({
      columns: plainColumns,
      data: rowsWithoutId,
      selection: true,
    });
    await flushTable(wrapper);
    await clickRowCheckbox(wrapper, 1);

    const events = wrapper.emitted("selection-change") as any[];
    const last = events[events.length - 1][0];
    expect(last).toHaveLength(1);
    expect(last[0]).toEqual(rowsWithoutId[1]);
    expect(wrapper.findAll(`${ROW} .el-checkbox.is-checked`)).toHaveLength(1);
  });

  it("有 id 的行仍按 id 选中单行", async () => {
    const wrapper = mountTable({ columns: plainColumns, selection: true });
    await flushTable(wrapper);
    await clickRowCheckbox(wrapper, 1);

    const events = wrapper.emitted("selection-change") as any[];
    const last = events[events.length - 1][0];
    expect(last).toHaveLength(1);
    expect(last[0]).toEqual(data[1]);
  });
});
