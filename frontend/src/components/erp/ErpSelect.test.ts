import { describe, it, expect, afterEach } from "vitest";
import { mount } from "@vue/test-utils";
import { h, defineComponent } from "vue";
import ElementPlus, { ElOption } from "element-plus";
import ErpSelect from "@/components/erp/ErpSelect.vue";
import type { ErpSelectOption } from "@/components/erp/types";

/**
 * ★ ErpSelect 是 Element Plus 的 el-select 的薄封装，自己只干四件事：
 *   1. 把 props 原样透传给内部的 el-select（受控 modelValue 等）；
 *   2. 浮层类名：默认拼上 .erp-popover，调用方传的类名**追加**在后面（不能覆盖默认）；
 *   3. width：数字按 px 处理，字符串原样，落到根节点的内联样式；
 *   4. 两种用法二选一 —— 给了 default 插槽用调用方自己的 el-option，
 *      没给才用 options prop 渲染。
 *
 *   el-select 自身的下拉展开、搜索、键盘操作、单选/多选的交互都**不测** ——
 *   那是 Element Plus 的职责，测了只会变成测第三方库。
 *   这里测的全是「我们的封装到底往 Element Plus 传了什么」。
 */

/** 组件声明的 props（这里手写一份，避免 mount 时传错名字才发现） */
type ErpSelectProps = Partial<{
  modelValue: string | number | boolean | unknown[] | Record<string, unknown> | undefined;
  options: ErpSelectOption[];
  placeholder: string;
  clearable: boolean;
  multiple: boolean;
  filterable: boolean;
  disabled: boolean;
  size: "large" | "default" | "small" | "";
  width: string | number;
  teleported: boolean;
  popperClass: string;
}>;

/** 只关心「能卸载」这一件事，避免把 wrapper 的具体类型写死造成循环引用 */
const wrappers: Array<{ unmount: () => void }> = [];

/** 统一的挂载入口：挂到 document.body（el-select 的 popper 需要真实文档），登记以便卸载 */
function mountSelect(props: ErpSelectProps = {}, slots?: Record<string, unknown>) {
  const wrapper = mount(ErpSelect, {
    props: { ...props },
    slots: slots as never,
    global: { plugins: [ElementPlus] },
    attachTo: document.body,
  });
  wrappers.push(wrapper);
  return wrapper;
}

/** 拿到内部那个 el-select，用它来断言「组件到底传了什么下去」 */
function selectOf(wrapper: ReturnType<typeof mountSelect>) {
  return wrapper.findComponent({ name: "ElSelect" });
}

/** 取某个事件第一次 emit 出来的参数 */
function firstPayload(wrapper: ReturnType<typeof mountSelect>, event: string): unknown {
  const emitted = wrapper.emitted(event);
  return emitted ? emitted[0][0] : undefined;
}

/** 拿根节点上的内联 style（宽度等就是落在这里） */
function rootStyleOf(wrapper: ReturnType<typeof mountSelect>): string {
  return wrapper.attributes("style") ?? "";
}

afterEach(() => {
  wrappers.forEach((wrapper) => wrapper.unmount());
  wrappers.length = 0;
  document.body.innerHTML = "";
});

describe("ErpSelect —— 透传给 el-select 的属性", () => {
  it("modelValue 原样传给 el-select", () => {
    const wrapper = mountSelect({ modelValue: "a" });
    expect(selectOf(wrapper).props("modelValue")).toBe("a");
  });

  it("★ 外部 modelValue 变化后，el-select 跟着变（受控）", async () => {
    const wrapper = mountSelect({ modelValue: "a" });
    expect(selectOf(wrapper).props("modelValue")).toBe("a");

    await wrapper.setProps({ modelValue: "b" });
    expect(selectOf(wrapper).props("modelValue")).toBe("b");
  });

  it("placeholder 默认「请选择」，可自定义", () => {
    expect(selectOf(mountSelect()).props("placeholder")).toBe("请选择");
    expect(selectOf(mountSelect({ placeholder: "选角色" })).props("placeholder")).toBe("选角色");
  });

  it("★ clearable 默认 true，可关掉", () => {
    expect(selectOf(mountSelect()).props("clearable")).toBe(true);
    expect(selectOf(mountSelect({ clearable: false })).props("clearable")).toBe(false);
  });

  it("multiple 默认 false，可打开", () => {
    expect(selectOf(mountSelect()).props("multiple")).toBe(false);
    expect(selectOf(mountSelect({ multiple: true })).props("multiple")).toBe(true);
  });

  it("filterable 默认 false，可打开", () => {
    expect(selectOf(mountSelect()).props("filterable")).toBe(false);
    expect(selectOf(mountSelect({ filterable: true })).props("filterable")).toBe(true);
  });

  it("disabled 默认 false，可禁用", () => {
    expect(selectOf(mountSelect()).props("disabled")).toBe(false);
    expect(selectOf(mountSelect({ disabled: true })).props("disabled")).toBe(true);
  });

  it("size 默认空串，可指定 large / small", () => {
    expect(selectOf(mountSelect()).props("size")).toBe("");
    expect(selectOf(mountSelect({ size: "large" })).props("size")).toBe("large");
    expect(selectOf(mountSelect({ size: "small" })).props("size")).toBe("small");
  });

  it("★ teleported 默认 true（浮层挂 body，不被 overflow 裁掉）", () => {
    expect(selectOf(mountSelect()).props("teleported")).toBe(true);
    expect(selectOf(mountSelect({ teleported: false })).props("teleported")).toBe(false);
  });
});

describe("ErpSelect —— 浮层类名（popper-class）", () => {
  it("★ 默认就是 erp-popover（玻璃材质的样式挂在这个类名上）", () => {
    const wrapper = mountSelect();
    expect(selectOf(wrapper).props("popperClass")).toBe("erp-popover");
  });

  it("★ 调用方传了类名时是「默认值 + 业务值」拼接，业务值不能覆盖默认值", () => {
    // 业务类名如果能覆盖 erp-popover，玻璃材质就没了 —— 所以必须是拼接。
    const wrapper = mountSelect({ popperClass: "my-popper" });
    expect(selectOf(wrapper).props("popperClass")).toBe("erp-popover my-popper");
  });

  it("★ 多个业务类名按原顺序拼在默认类名后面", () => {
    const wrapper = mountSelect({ popperClass: "a b" });
    expect(selectOf(wrapper).props("popperClass")).toBe("erp-popover a b");
  });

  it("★ 传空白串时退化成默认类名（不会多出一串空格）", () => {
    const wrapper = mountSelect({ popperClass: "   " });
    expect(selectOf(wrapper).props("popperClass")).toBe("erp-popover");
  });
});

describe("ErpSelect —— width 宽度", () => {
  it("★ 传数字时按 px 处理", () => {
    const wrapper = mountSelect({ width: 200 });
    expect(rootStyleOf(wrapper)).toContain("width: 200px");
  });

  it("★ 传字符串时原样使用（支持 100% / 12rem 这类写法）", () => {
    const wrapper = mountSelect({ width: "50%" });
    expect(rootStyleOf(wrapper)).toContain("width: 50%");

    const remWrapper = mountSelect({ width: "12rem" });
    expect(rootStyleOf(remWrapper)).toContain("width: 12rem");
  });

  it("不传 width 时根节点不写死宽度（交给布局撑开）", () => {
    const wrapper = mountSelect();
    expect(rootStyleOf(wrapper)).not.toContain("width");
  });
});

describe("ErpSelect —— options 渲染成 el-option", () => {
  const options: ErpSelectOption[] = [
    { value: "a", label: "甲" },
    { value: "b", label: "乙", disabled: true },
  ];

  it("★ 没给 default 插槽时，按 options 逐个渲染 el-option", () => {
    const wrapper = mountSelect({ options });
    const rendered = wrapper.findAllComponents({ name: "ElOption" });
    expect(rendered).toHaveLength(2);
    expect(rendered[0].props("label")).toBe("甲");
    expect(rendered[0].props("value")).toBe("a");
  });

  it("★ option 上的 disabled 透传给 el-option", () => {
    const wrapper = mountSelect({ options });
    const rendered = wrapper.findAllComponents({ name: "ElOption" });
    expect(rendered[0].props("disabled")).toBeFalsy();
    expect(rendered[1].props("disabled")).toBe(true);
  });

  it("options 为空数组时不会渲染出空选项", () => {
    const wrapper = mountSelect({ options: [] });
    expect(wrapper.findAllComponents({ name: "ElOption" })).toHaveLength(0);
  });

  it("★ 给了 default 插槽时，options 被忽略（用调用方自己写的 el-option）", () => {
    // 这是两种用法的分界：调用方都写了 el-option，就不该再把 options 也渲染一遍。
    const wrapper = mountSelect({ options }, {
      default: () => h(ElOption, { label: "自定义", value: "x" }),
    });
    const rendered = wrapper.findAllComponents({ name: "ElOption" });
    expect(rendered).toHaveLength(1);
    expect(rendered[0].props("label")).toBe("自定义");
    // options 里的「甲 / 乙」一个都不该出现
    expect(wrapper.text()).not.toContain("甲");
    expect(wrapper.text()).not.toContain("乙");
  });

  it("★ option 传了 icon 时，选项里渲染出图标和文字", async () => {
    const Icon = defineComponent({
      name: "FakeIcon",
      render: () => h("i", { class: "fake-icon" }),
    });
    const wrapper = mountSelect({
      options: [{ value: "a", label: "带图标", icon: Icon }],
    });
    const option = wrapper.findComponent({ name: "ElOption" });
    expect(option.vm.$slots.default).toBeTruthy();
    // 选项内容渲染在下拉浮层里（teleport 到 body），得先把浮层打开
    await wrapper.find(".el-select__wrapper").trigger("click");
    await wrapper.vm.$nextTick();
    await new Promise((r) => setTimeout(r, 50));

    expect(document.body.querySelector(".fake-icon")).toBeTruthy();
    expect(document.body.querySelector(".erp-select__label")?.textContent).toBe("带图标");
  });
});

describe("ErpSelect —— 透传的插槽", () => {
  it("★ prefix 插槽透传给 el-select，并且真的渲染出来", () => {
    const wrapper = mountSelect({}, { prefix: () => h("span", { class: "my-prefix" }, "前") });
    expect(selectOf(wrapper).vm.$slots.prefix).toBeTruthy();
    expect(wrapper.find(".my-prefix").exists()).toBe(true);
  });

  it("★ empty 插槽透传给 el-select", () => {
    const wrapper = mountSelect({}, { empty: () => h("span", { class: "my-empty" }, "没有数据") });
    expect(selectOf(wrapper).vm.$slots.empty).toBeTruthy();
  });

  it("★ tag 插槽透传给 el-select", () => {
    const wrapper = mountSelect({ multiple: true }, { tag: () => h("span", { class: "my-tag" }, "标记") });
    expect(selectOf(wrapper).vm.$slots.tag).toBeTruthy();
  });

  it("没给这些插槽时，el-select 上也不会凭空多出对应插槽", () => {
    const wrapper = mountSelect();
    const slots = selectOf(wrapper).vm.$slots;
    expect(slots.prefix).toBeFalsy();
    expect(slots.empty).toBeFalsy();
    expect(slots.tag).toBeFalsy();
  });
});

describe("ErpSelect —— 事件透传", () => {
  it("★ el-select 选中变化时 emit update:modelValue", async () => {
    const wrapper = mountSelect({ modelValue: "a" });

    selectOf(wrapper).vm.$emit("update:modelValue", "b");
    await wrapper.vm.$nextTick();

    expect(firstPayload(wrapper, "update:modelValue")).toBe("b");
  });

  it("★ el-select 变化时 emit change", async () => {
    const wrapper = mountSelect({ modelValue: "a" });

    selectOf(wrapper).vm.$emit("change", "b");
    await wrapper.vm.$nextTick();

    expect(firstPayload(wrapper, "change")).toBe("b");
  });

  it("★ 下拉展开/收起时 emit visible-change（带 true / false）", async () => {
    const wrapper = mountSelect();

    selectOf(wrapper).vm.$emit("visible-change", true);
    await wrapper.vm.$nextTick();
    expect(firstPayload(wrapper, "visible-change")).toBe(true);

    selectOf(wrapper).vm.$emit("visible-change", false);
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted("visible-change")![1][0]).toBe(false);
  });

  it("★ 点清空按钮时 emit clear", async () => {
    const wrapper = mountSelect({ modelValue: "a", clearable: true });

    selectOf(wrapper).vm.$emit("clear");
    await wrapper.vm.$nextTick();

    expect(wrapper.emitted("clear")).toHaveLength(1);
  });
});
