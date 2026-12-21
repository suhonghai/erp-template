import { describe, it, expect, afterEach } from "vitest";
import { mount } from "@vue/test-utils";
import ElementPlus from "element-plus";
import type { TreeNodeData } from "element-plus";
import TreeSelect from "@/components/erp/TreeSelect.vue";

/**
 * ★ TreeSelect 是纯受控组件，自己只干三件事：
 *   1. value / modelValue **双写法**同步成一个 innerValue（modelValue 优先）；
 *   2. labelKey / childrenKey 组装成 el-tree-select 的 treeProps；
 *   3. 选中变化时同时 emit update:value / update:modelValue / change。
 *
 *   el-tree-select 自身的下拉展开、搜索、树的渲染都**不测** ——
 *   那是 Element Plus 的职责，测了只会变成测第三方库。
 */

const treeData: TreeNodeData[] = [
  { id: 1, deptName: "总公司", children: [{ id: 2, deptName: "研发部" }] },
  { id: 3, deptName: "市场部" },
];

/** 组件声明的 props（这里手写一份，避免 mount 时传错名字才发现） */
type TreeSelectProps = Partial<{
  data: TreeNodeData[];
  value: string | number | unknown[];
  modelValue: string | number | unknown[];
  placeholder: string;
  disabled: boolean;
  clearable: boolean;
  multiple: boolean;
  checkStrictly: boolean;
  labelKey: string;
  childrenKey: string;
  nodeKey: string;
}>;

/** 只关心「能卸载」这一件事，避免把 wrapper 的具体类型写死造成循环引用 */
const wrappers: Array<{ unmount: () => void }> = [];

/** 统一的挂载入口：挂到 document.body（el-select 的 popper 需要真实文档），登记以便卸载 */
function mountTree(props: TreeSelectProps = {}) {
  const wrapper = mount(TreeSelect, {
    props: { data: treeData, ...props },
    global: { plugins: [ElementPlus] },
    attachTo: document.body,
  });
  wrappers.push(wrapper);
  return wrapper;
}

/** 拿到内部那个 el-tree-select，用它来断言「组件到底传了什么下去」 */
function treeOf(wrapper: ReturnType<typeof mountTree>) {
  return wrapper.findComponent({ name: "ElTreeSelect" });
}

/** 取某个事件第一次 emit 出来的参数 */
function firstPayload(wrapper: ReturnType<typeof mountTree>, event: string): unknown {
  const emitted = wrapper.emitted(event);
  return emitted ? emitted[0][0] : undefined;
}

afterEach(() => {
  wrappers.forEach((wrapper) => wrapper.unmount());
  wrappers.length = 0;
  document.body.innerHTML = "";
});

describe("TreeSelect —— innerValue 的双写法同步", () => {
  it("只给 value 时，选中值透传给 el-tree-select", () => {
    const wrapper = mountTree({ value: 1 });
    expect(treeOf(wrapper).props("modelValue")).toBe(1);
  });

  it("只给 modelValue 时，选中值透传给 el-tree-select", () => {
    const wrapper = mountTree({ modelValue: "3" });
    expect(treeOf(wrapper).props("modelValue")).toBe("3");
  });

  it("★ 两个都给时 modelValue 优先于 value", () => {
    // 历史包袱：早期只有 value，后来统一成 modelValue，
    // 迁移期两种写法可能同时存在 —— 必须是 modelValue 说了算。
    const wrapper = mountTree({ value: 1, modelValue: 3 });
    expect(treeOf(wrapper).props("modelValue")).toBe(3);
  });

  it("★ modelValue 从 undefined 变成有值后，优先级立刻切换过去", async () => {
    const wrapper = mountTree({ value: 1 });
    expect(treeOf(wrapper).props("modelValue")).toBe(1);

    await wrapper.setProps({ modelValue: 2 });
    expect(treeOf(wrapper).props("modelValue")).toBe(2);
  });

  it("两者都不给时用 value 的默认值（空串），不会渲染成 undefined", () => {
    const wrapper = mountTree();
    expect(treeOf(wrapper).props("modelValue")).toBe("");
  });

  it("数组选中值（multiple 场景）原样透传", () => {
    const wrapper = mountTree({ value: [1, 2], multiple: true });
    expect(treeOf(wrapper).props("modelValue")).toEqual([1, 2]);
  });

  it("★ 外部 value 变化后，内部选中值跟着变", async () => {
    const wrapper = mountTree({ value: 1 });
    await wrapper.setProps({ value: 3 });
    expect(treeOf(wrapper).props("modelValue")).toBe(3);
  });
});

describe("TreeSelect —— treeProps 组装", () => {
  it("默认用 deptName 当 label、children 当 children", () => {
    const wrapper = mountTree();
    expect(treeOf(wrapper).props("props")).toEqual({
      label: "deptName",
      children: "children",
    });
  });

  it("★ 自定义 labelKey 生效", () => {
    const wrapper = mountTree({ labelKey: "name" });
    expect(treeOf(wrapper).props("props")).toEqual({
      label: "name",
      children: "children",
    });
  });

  it("★ 自定义 childrenKey 生效", () => {
    const wrapper = mountTree({ childrenKey: "kids" });
    expect(treeOf(wrapper).props("props")).toEqual({
      label: "deptName",
      children: "kids",
    });
  });

  it("labelKey 与 childrenKey 可以同时自定义", () => {
    const wrapper = mountTree({ labelKey: "title", childrenKey: "nodes" });
    expect(treeOf(wrapper).props("props")).toEqual({
      label: "title",
      children: "nodes",
    });
  });
});

describe("TreeSelect —— 透传给 el-tree-select 的属性", () => {
  it("data 原样传下去", () => {
    const wrapper = mountTree();
    expect(treeOf(wrapper).props("data")).toEqual(treeData);
  });

  it("placeholder 默认「请选择」，可自定义", () => {
    expect(treeOf(mountTree()).props("placeholder")).toBe("请选择");
    expect(treeOf(mountTree({ placeholder: "选部门" })).props("placeholder")).toBe("选部门");
  });

  it("★ disabled 透传", () => {
    expect(treeOf(mountTree({ disabled: true })).props("disabled")).toBe(true);
    expect(treeOf(mountTree({ disabled: false })).props("disabled")).toBe(false);
  });

  it("clearable / multiple / checkStrictly 都透传", () => {
    const wrapper = mountTree({ clearable: false, multiple: true, checkStrictly: false });
    const tree = treeOf(wrapper);
    expect(tree.props("clearable")).toBe(false);
    expect(tree.props("multiple")).toBe(true);
    expect(tree.props("checkStrictly")).toBe(false);
  });

  it("checkStrictly 默认是 true（父子不关联）", () => {
    expect(treeOf(mountTree()).props("checkStrictly")).toBe(true);
  });
});

describe("TreeSelect —— nodeKey（节点主键字段名）", () => {
  it("默认 node-key 是 id", () => {
    expect(treeOf(mountTree()).props("nodeKey")).toBe("id");
  });

  it("★ 自定义 nodeKey 生效（后端树主键不叫 id 时靠它回显）", () => {
    // 以前 node-key 是写死的 "id"，后端返回 deptId 时 el-tree-select 找不到节点，
    // 选中项回显和高亮会直接失效（modelValue 传对也没用）。
    expect(treeOf(mountTree({ nodeKey: "deptId" })).props("nodeKey")).toBe("deptId");
  });

  it("nodeKey 与 labelKey / childrenKey 互不影响", () => {
    const wrapper = mountTree({ nodeKey: "deptId", labelKey: "name", childrenKey: "kids" });
    const tree = treeOf(wrapper);
    expect(tree.props("nodeKey")).toBe("deptId");
    expect(tree.props("props")).toEqual({ label: "name", children: "kids" });
  });
});

describe("TreeSelect —— 选中变化时的事件", () => {
  it("★ el-tree-select 选中后同时 emit update:value / update:modelValue / change", async () => {
    const wrapper = mountTree({ value: 1 });

    // 模拟用户在 el-tree-select 里选了 id=2 的节点
    treeOf(wrapper).vm.$emit("update:modelValue", 2);
    await wrapper.vm.$nextTick();

    expect(firstPayload(wrapper, "update:value")).toBe(2);
    expect(firstPayload(wrapper, "update:modelValue")).toBe(2);
    expect(firstPayload(wrapper, "change")).toBe(2);
  });

  it("★ 三个事件带的是同一个值（多选时是数组）", async () => {
    const wrapper = mountTree({ value: [], multiple: true });

    treeOf(wrapper).vm.$emit("update:modelValue", [1, 3]);
    await wrapper.vm.$nextTick();

    expect(firstPayload(wrapper, "update:value")).toEqual([1, 3]);
    expect(firstPayload(wrapper, "update:modelValue")).toEqual([1, 3]);
    expect(firstPayload(wrapper, "change")).toEqual([1, 3]);
  });

  it("★ 清空选择时 emit 的是空串而不是 undefined", async () => {
    const wrapper = mountTree({ value: 1 });

    treeOf(wrapper).vm.$emit("update:modelValue", "");
    await wrapper.vm.$nextTick();

    expect(firstPayload(wrapper, "update:modelValue")).toBe("");
  });
});
