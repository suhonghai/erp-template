import { describe, it, expect, afterEach } from "vitest";
import { mount } from "@vue/test-utils";
import { h, defineComponent } from "vue";
import ElementPlus from "element-plus";
import ErpDropdown from "@/components/erp/ErpDropdown.vue";
import type { ErpDropdownOption } from "@/components/erp/types";

/**
 * ★ ErpDropdown 是 Element Plus 的 el-dropdown 的薄封装，自己只干三件事：
 *   1. 把 props 原样透传给内部的 el-dropdown（trigger / placement / hide-on-click）；
 *   2. 浮层类名：默认拼上 .erp-popover，调用方传的类名**追加**在后面（不能覆盖默认）；
 *   3. 两种用法二选一 —— 给了 dropdown 插槽就完全自定义菜单内容，
 *      没给才走 options prop 渲染成 el-dropdown-menu + 一堆 el-dropdown-item。
 *
 *   el-dropdown 自身的浮层动画、hover 展开、键盘导航都**不测** ——
 *   那是 Element Plus 的职责，测了只会变成测第三方库。
 *   这里测的全是「我们的封装到底往 Element Plus 传了什么 / 渲染了什么」。
 */

/** 组件声明的 props（这里手写一份，避免 mount 时传错名字才发现） */
type ErpDropdownProps = Partial<{
  options: ErpDropdownOption[];
  trigger: "hover" | "click" | "contextmenu";
  placement: "top" | "top-start" | "top-end" | "bottom" | "bottom-start" | "bottom-end";
  hideOnClick: boolean;
  popperClass: string;
}>;

/** 只关心「能卸载」这一件事，避免把 wrapper 的具体类型写死造成循环引用 */
const wrappers: Array<{ unmount: () => void }> = [];

/** 统一的挂载入口：挂到 document.body（el-dropdown 的浮层需要真实文档），登记以便卸载 */
function mountDropdown(props: ErpDropdownProps = {}, slots?: Record<string, unknown>) {
  const wrapper = mount(ErpDropdown, {
    props: { ...props },
    slots: slots as never,
    global: { plugins: [ElementPlus] },
    attachTo: document.body,
  });
  wrappers.push(wrapper);
  return wrapper;
}

/** 拿到内部那个 el-dropdown，用它来断言「组件到底传了什么下去」 */
function dropdownOf(wrapper: ReturnType<typeof mountDropdown>) {
  return wrapper.findComponent({ name: "ElDropdown" });
}

/** 取某个事件第一次 emit 出来的参数 */
function firstPayload(wrapper: ReturnType<typeof mountDropdown>, event: string): unknown {
  const emitted = wrapper.emitted(event);
  return emitted ? emitted[0][0] : undefined;
}

/**
 * ★ el-dropdown 的菜单浮层是 teleport 到 body 的，
 *   所以 DOM 断言要绕开 wrapper.html()，直接查 document.body。
 */
function menuItems(): HTMLElement[] {
  return Array.from(document.body.querySelectorAll<HTMLElement>("li.el-dropdown-menu__item"));
}

afterEach(() => {
  wrappers.forEach((wrapper) => wrapper.unmount());
  wrappers.length = 0;
  document.body.innerHTML = "";
});

describe("ErpDropdown —— 透传给 el-dropdown 的属性", () => {
  it("★ trigger 默认 hover，可改成 click / contextmenu", () => {
    expect(dropdownOf(mountDropdown()).props("trigger")).toBe("hover");
    expect(dropdownOf(mountDropdown({ trigger: "click" })).props("trigger")).toBe("click");
    expect(dropdownOf(mountDropdown({ trigger: "contextmenu" })).props("trigger")).toBe("contextmenu");
  });

  it("★ placement 默认 bottom-start，可改", () => {
    expect(dropdownOf(mountDropdown()).props("placement")).toBe("bottom-start");
    expect(dropdownOf(mountDropdown({ placement: "top-end" })).props("placement")).toBe("top-end");
  });

  it("★ hide-on-click 默认 true（点菜单项后自动收起），可关掉", () => {
    expect(dropdownOf(mountDropdown()).props("hideOnClick")).toBe(true);
    expect(dropdownOf(mountDropdown({ hideOnClick: false })).props("hideOnClick")).toBe(false);
  });

  it("不传 options 也能正常渲染（默认空数组，不报错）", () => {
    const wrapper = mountDropdown();
    expect(wrapper.findComponent({ name: "ElDropdown" }).exists()).toBe(true);
    expect(wrapper.findAllComponents({ name: "ElDropdownItem" })).toHaveLength(0);
  });
});

describe("ErpDropdown —— 浮层类名（popper-class）", () => {
  it("★ 默认就是 erp-popover（玻璃材质的样式挂在这个类名上）", () => {
    const wrapper = mountDropdown();
    expect(dropdownOf(wrapper).props("popperClass")).toBe("erp-popover");
  });

  it("★ 调用方传了类名时是「默认值 + 业务值」拼接，业务值不能覆盖默认值", () => {
    // 业务类名如果能覆盖 erp-popover，玻璃材质就没了 —— 所以必须是拼接。
    const wrapper = mountDropdown({ popperClass: "my-popper" });
    expect(dropdownOf(wrapper).props("popperClass")).toBe("erp-popover my-popper");
  });

  it("★ 传空白串时退化成默认类名（不会多出一串空格）", () => {
    const wrapper = mountDropdown({ popperClass: "   " });
    expect(dropdownOf(wrapper).props("popperClass")).toBe("erp-popover");
  });
});

describe("ErpDropdown —— options 路径渲染菜单项", () => {
  const options: ErpDropdownOption[] = [
    { value: "edit", label: "编辑" },
    { value: "del", label: "删除", danger: true },
    { value: "copy", label: "复制", disabled: true },
  ];

  it("★ 没给 dropdown 插槽时，渲染出 el-dropdown-menu", () => {
    const wrapper = mountDropdown({ options });
    expect(wrapper.findComponent({ name: "ElDropdownMenu" }).exists()).toBe(true);
  });

  it("★ 每个非 divider 选项渲染成一个 el-dropdown-item", () => {
    const wrapper = mountDropdown({ options });
    expect(wrapper.findAllComponents({ name: "ElDropdownItem" })).toHaveLength(3);
    expect(menuItems()).toHaveLength(3);
  });

  it("★ 选项的 label 渲染成菜单项里的文字", () => {
    mountDropdown({ options });
    const texts = menuItems().map((li) => li.textContent?.trim());
    expect(texts).toEqual(["编辑", "删除", "复制"]);
  });

  it("★ divider 选项渲染成分隔线，不是菜单项", () => {
    const wrapper = mountDropdown({
      options: [
        { value: "a", label: "甲" },
        { value: "b", label: "乙", divider: true },
        { value: "c", label: "丙" },
      ],
    });

    // 分隔线是一个 li.erp-dropdown__divider，role=separator
    const dividers = document.body.querySelectorAll("li.erp-dropdown__divider");
    expect(dividers).toHaveLength(1);
    expect(dividers[0].getAttribute("role")).toBe("separator");

    // 它不能被算成菜单项
    expect(wrapper.findAllComponents({ name: "ElDropdownItem" })).toHaveLength(2);
    expect(menuItems()).toHaveLength(2);
    expect(menuItems().map((li) => li.textContent?.trim())).toEqual(["甲", "丙"]);
  });

  it("★ 全是 divider 时一条菜单项都没有", () => {
    const wrapper = mountDropdown({
      options: [
        { value: "a", label: "甲", divider: true },
        { value: "b", label: "乙", divider: true },
      ],
    });
    expect(wrapper.findAllComponents({ name: "ElDropdownItem" })).toHaveLength(0);
    expect(document.body.querySelectorAll("li.erp-dropdown__divider")).toHaveLength(2);
  });

  it("★ danger 选项的菜单项上带 is-danger 类", () => {
    mountDropdown({ options });
    const dangerItem = menuItems()[1];
    expect(dangerItem.classList.contains("is-danger")).toBe(true);
    // 普通项不该带
    expect(menuItems()[0].classList.contains("is-danger")).toBe(false);
  });

  it("★ disabled 透传给 el-dropdown-item", () => {
    const wrapper = mountDropdown({ options });
    const items = wrapper.findAllComponents({ name: "ElDropdownItem" });
    expect(items[0].props("disabled")).toBeFalsy();
    expect(items[2].props("disabled")).toBe(true);
  });

  it("★ command 优先用选项自己的 command，没有才回落到 value", () => {
    const wrapper = mountDropdown({
      options: [
        { value: "v1", label: "有 command", command: "c1" },
        { value: "v2", label: "只有 value" },
      ],
    });
    const items = wrapper.findAllComponents({ name: "ElDropdownItem" });
    expect(items[0].props("command")).toBe("c1");
    expect(items[1].props("command")).toBe("v2");
  });

  it("★ option 传了 icon 时，菜单项里渲染出图标", () => {
    const Icon = defineComponent({
      name: "FakeIcon",
      render: () => h("i", { class: "fake-icon" }),
    });
    mountDropdown({
      options: [{ value: "a", label: "带图标", icon: Icon }],
    });
    expect(document.body.querySelector(".erp-dropdown__icon .fake-icon")).toBeTruthy();
  });
});

describe("ErpDropdown —— command 事件", () => {
  it("★ 点击菜单项后 emit command，值就是这一项的 command", async () => {
    const wrapper = mountDropdown({
      options: [
        { value: "v1", label: "有 command", command: "c1" },
        { value: "v2", label: "只有 value" },
      ],
    });

    // 浮层是 teleport 到 body 的，要直接对 DOM 派发 click
    menuItems()[0].dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await wrapper.vm.$nextTick();

    expect(firstPayload(wrapper, "command")).toBe("c1");
  });

  it("★ 没有单独 command 的项，emit 的是它的 value", async () => {
    const wrapper = mountDropdown({
      options: [
        { value: "v1", label: "有 command", command: "c1" },
        { value: "v2", label: "只有 value" },
      ],
    });

    menuItems()[1].dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await wrapper.vm.$nextTick();

    expect(firstPayload(wrapper, "command")).toBe("v2");
  });
});

describe("ErpDropdown —— dropdown 插槽", () => {
  it("★ 给了 dropdown 插槽时以插槽内容为准，options 被忽略", () => {
    const wrapper = mountDropdown(
      { options: [{ value: "a", label: "选项甲" }] },
      { dropdown: () => h("span", { class: "custom-menu" }, "完全自定义") },
    );

    // options 一个菜单项都不该渲染
    expect(wrapper.findAllComponents({ name: "ElDropdownItem" })).toHaveLength(0);
    expect(menuItems()).toHaveLength(0);
    expect(document.body.querySelector(".custom-menu")).toBeTruthy();
    expect(document.body.textContent).not.toContain("选项甲");
  });

  it("★ 没给 dropdown 插槽时，才渲染 el-dropdown-menu", () => {
    const wrapper = mountDropdown({ options: [{ value: "a", label: "甲" }] });
    expect(wrapper.findComponent({ name: "ElDropdownMenu" }).exists()).toBe(true);
    expect(wrapper.findAllComponents({ name: "ElDropdownItem" })).toHaveLength(1);
  });

  it("default 插槽渲染成触发器内容", () => {
    const wrapper = mountDropdown({}, { default: () => h("button", { class: "my-trigger" }, "更多") });
    expect(wrapper.find(".my-trigger").exists()).toBe(true);
  });
});

describe("ErpDropdown —— visible-change 事件", () => {
  it("★ el-dropdown 的显隐变化被透传出去（带 true / false）", async () => {
    const wrapper = mountDropdown();

    dropdownOf(wrapper).vm.$emit("visible-change", true);
    await wrapper.vm.$nextTick();
    expect(firstPayload(wrapper, "visible-change")).toBe(true);

    dropdownOf(wrapper).vm.$emit("visible-change", false);
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted("visible-change")![1][0]).toBe(false);
  });
});
