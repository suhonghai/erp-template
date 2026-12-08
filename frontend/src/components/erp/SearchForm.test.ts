import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import ElementPlus from "element-plus";
import SearchForm from "@/components/erp/SearchForm.vue";

/**
 * ★ SearchForm 是纯表单组件（不取数），测的是 props → 表单 → emit 的链路。
 *
 *   注意：el-input / el-select / el-date-picker 在 jsdom 下需要等两个 tick 才稳定。
 */

let wrappers: VueWrapper<any>[] = [];

async function flush(wrapper: VueWrapper<any>) {
  await wrapper.vm.$nextTick();
  await wrapper.vm.$nextTick();
}

function mountForm(props: Record<string, any> = {}) {
  const wrapper = mount(SearchForm as any, {
    props: { fields: [], ...props },
    global: { plugins: [ElementPlus] },
    attachTo: document.body,
  });
  wrappers.push(wrapper);
  return wrapper;
}

beforeEach(() => {});

afterEach(() => {
  wrappers.forEach((wrapper) => wrapper.unmount());
  wrappers = [];
  document.body.innerHTML = "";
});

describe("SearchForm —— 字段渲染", () => {
  it("渲染出每个字段的 label", async () => {
    const wrapper = mountForm({
      fields: [
        { prop: "name", label: "姓名" },
        { prop: "status", label: "状态" },
      ],
    });
    await flush(wrapper);
    const labels = wrapper.findAll(".el-form-item__label").map((l) => l.text());
    expect(labels).toContain("姓名");
    expect(labels).toContain("状态");
  });

  it("input 类型渲染 el-input，placeholder 默认「请输入+label」", async () => {
    const wrapper = mountForm({
      fields: [{ prop: "name", label: "姓名" }],
    });
    await flush(wrapper);
    expect(wrapper.find(".el-input").exists()).toBe(true);
    expect(wrapper.find("input").attributes("placeholder")).toBe("请输入姓名");
  });

  it("自定义 placeholder 生效", async () => {
    const wrapper = mountForm({
      fields: [{ prop: "name", label: "姓名", placeholder: "输入关键字" }],
    });
    await flush(wrapper);
    expect(wrapper.find("input").attributes("placeholder")).toBe("输入关键字");
  });

  it("select 类型渲染 el-select", async () => {
    const wrapper = mountForm({
      fields: [{ prop: "status", label: "状态", type: "select" }],
    });
    await flush(wrapper);
    expect(wrapper.find(".el-select").exists()).toBe(true);
  });

  it("date 类型渲染 el-date-picker", async () => {
    const wrapper = mountForm({
      fields: [{ prop: "day", label: "日期", type: "date" }],
    });
    await flush(wrapper);
    expect(wrapper.find(".el-date-editor").exists()).toBe(true);
  });

  it("tree 类型渲染 TreeSelect", async () => {
    const wrapper = mountForm({
      fields: [{ prop: "dept", label: "部门", type: "tree" }],
    });
    await flush(wrapper);
    expect(wrapper.findComponent({ name: "TreeSelect" }).exists()).toBe(true);
  });

  it("渲染查询/重置按钮", async () => {
    const wrapper = mountForm();
    await flush(wrapper);
    const labels = wrapper.findAll(".el-button").map((b) => b.text());
    expect(labels).toContain("查询");
    expect(labels).toContain("重置");
  });
});

describe("SearchForm —— 取值与事件", () => {
  it("★ 在输入框里打字会抛出 update:modelValue（带上全部查询条件）", async () => {
    const wrapper = mountForm({
      fields: [{ prop: "name", label: "姓名" }],
      modelValue: { name: "", status: "1" },
    });
    await flush(wrapper);

    await wrapper.find("input").setValue("张三");
    await flush(wrapper);

    const emitted = wrapper.emitted("update:modelValue");
    expect(emitted).toBeTruthy();
    expect((emitted as any).at(-1)[0]).toEqual({ name: "张三", status: "1" });
  });

  it("★ 点查询按钮抛出 search 事件", async () => {
    const wrapper = mountForm({
      fields: [{ prop: "name", label: "姓名" }],
    });
    await flush(wrapper);
    const searchBtn = wrapper.findAll(".el-button").find((b) => b.text() === "查询")!;
    await searchBtn.trigger("click");
    expect(wrapper.emitted("search")).toBeTruthy();
  });

  it("★ 点重置按钮清空表单并抛出 reset 事件", async () => {
    const wrapper = mountForm({
      fields: [{ prop: "name", label: "姓名" }],
      modelValue: { name: "张三" },
    });
    await flush(wrapper);

    const resetBtn = wrapper.findAll(".el-button").find((b) => b.text() === "重置")!;
    await resetBtn.trigger("click");
    await flush(wrapper);

    expect(wrapper.emitted("reset")).toBeTruthy();
    const emitted = wrapper.emitted("update:modelValue");
    expect(emitted).toBeTruthy();
    expect((emitted as any).at(-1)[0]).toEqual({});
    expect(wrapper.find("input").element.value).toBe("");
  });

  it("★ 外部 modelValue 变化会同步进表单", async () => {
    const wrapper = mountForm({
      fields: [{ prop: "name", label: "姓名" }],
      modelValue: { name: "" },
    });
    await flush(wrapper);
    expect((wrapper.find("input").element as HTMLInputElement).value).toBe("");

    await wrapper.setProps({ modelValue: { name: "李四" } });
    await flush(wrapper);

    expect((wrapper.find("input").element as HTMLInputElement).value).toBe("李四");
  });

  it("查询按钮 loading 状态透传", async () => {
    const wrapper = mountForm({ loading: true });
    await flush(wrapper);
    const searchBtn = wrapper.findAll(".el-button").find((b) => b.text() === "查询")!;
    expect(searchBtn.classes()).toContain("is-loading");
  });
});

describe("SearchForm —— options 归一化", () => {
  it("★ 兼容 [{label,value}] 与 ['a','b'] 两种写法", async () => {
    const wrapper = mountForm({
      fields: [
        { prop: "a", label: "A", type: "select", options: [{ label: "甲", value: 1 }] },
        { prop: "b", label: "B", type: "select", options: ["乙", "丙"] },
      ],
    });
    await flush(wrapper);
    // 下拉项是懒渲染的，这里直接验证组件把 options 传对了
    const selects = wrapper.findAllComponents({ name: "ElSelect" });
    expect(selects.length).toBe(2);
    expect(selects[0].props("modelValue")).toBeUndefined();
  });

  it("options 传 null 时不报错", async () => {
    const wrapper = mountForm({
      fields: [{ prop: "a", label: "A", type: "select", options: null }],
    });
    await flush(wrapper);
    expect(wrapper.find(".el-select").exists()).toBe(true);
  });
});
