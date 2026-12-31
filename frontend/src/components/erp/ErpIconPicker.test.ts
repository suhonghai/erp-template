import { describe, it, expect, afterEach } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import { nextTick } from "vue";
import ElementPlus from "element-plus";
import ErpIconPicker from "@/components/erp/ErpIconPicker.vue";
import { ICON_OPTIONS } from "@/utils/icons";

/**
 * ★ ErpIconPicker —— 菜单表单的图标选择器
 *
 *   原来这里是纯文本输入框，用户得「背图标名」（如 cog），
 *   填错还静默变成默认图标。这组测试盯的就是改造后的三个承诺：
 *     1. 当前选中的图标能看见（图标 + 中文名 + 存库名）；
 *     2. 面板里能**看到全部可选图标**，不留盲区；
 *     3. 选中 / 清空 都能正确把值抛回给表单（v-model）。
 *
 *   面板是 Teleport 到 body 的（GlassPopover），所以断言一律查 document.body。
 */

const wrappers: VueWrapper[] = [];

type PickerProps = Partial<{
  modelValue: string;
  placeholder: string;
  disabled: boolean;
  clearable: boolean;
}>;

function mountPicker(props: PickerProps = {}) {
  const wrapper = mount(ErpIconPicker, {
    props: { ...props },
    global: { plugins: [ElementPlus] },
    attachTo: document.body,
  });
  wrappers.push(wrapper);
  return wrapper;
}

/** 轮询等待某个条件成立（浮层展开/收起是异步的：要等 rAF 动画和 190ms 退场） */
async function waitFor<T>(
  probe: () => T | null | undefined,
  what = "条件",
  timeout = 1200
): Promise<T> {
  const start = Date.now();
  for (;;) {
    const value = probe();
    if (value) return value;
    if (Date.now() - start > timeout) {
      throw new Error(`等待超时：${what}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

/** 点触发器 → 等浮层真正展开（.is-open，动画只有两帧 rAF） */
async function openPanel(wrapper: VueWrapper) {
  await wrapper.find(".erp-icon-picker__trigger").trigger("click");
  await waitFor(
    () => document.body.querySelector(".gp-panel.is-open"),
    "面板展开"
  );
}

/** 面板里的候选格子（Teleport 到 body） */
function panelItems(): HTMLElement[] {
  return Array.from(
    document.body.querySelectorAll<HTMLElement>(".erp-icon-picker__item")
  );
}

/** 在搜索框里输入关键字（面板 teleport 到 body，要查 document） */
async function search(word: string) {
  const input = document.body.querySelector<HTMLInputElement>(
    ".erp-icon-picker__search input"
  );
  expect(input, "面板里应渲染出搜索框").toBeTruthy();
  input!.value = word;
  input!.dispatchEvent(new Event("input"));
  await nextTick();
}

afterEach(() => {
  wrappers.splice(0).forEach((w) => w.unmount());
  // 浮层是 Teleport 出去的，卸载后可能残留 190ms 的退场节点 —— 主动清掉
  document.body
    .querySelectorAll(".gp-popover, .gp-panel")
    .forEach((el) => el.remove());
});

describe("ErpIconPicker —— 触发器展示", () => {
  it("空值显示占位文案，不显示预览图标和清空按钮", () => {
    const wrapper = mountPicker({ placeholder: "点击选择图标" });
    expect(wrapper.find(".erp-icon-picker__placeholder").text()).toBe(
      "点击选择图标"
    );
    expect(wrapper.find(".erp-icon-picker__preview").exists()).toBe(false);
    expect(wrapper.find(".erp-icon-picker__clear").exists()).toBe(false);
  });

  it("★ 有值时同时显示 图标 / 中文名 / 存库名（用户能认出选的是哪个）", () => {
    const wrapper = mountPicker({ modelValue: "cog" });
    expect(wrapper.find(".erp-icon-picker__preview").exists()).toBe(true);
    expect(wrapper.find(".erp-icon-picker__label").text()).toBe("设置");
    expect(wrapper.find(".erp-icon-picker__name").text()).toBe("cog");
    expect(wrapper.find(".erp-icon-picker__placeholder").exists()).toBe(false);
  });

  it("历史数据里的非清单图标也要能预览（走 faToElIcon 兜底，不空白）", () => {
    const wrapper = mountPicker({ modelValue: "users" });
    expect(wrapper.find(".erp-icon-picker__preview").exists()).toBe(true);
    // "users" 不在可选清单里 → 中文名留空，但存库名照常显示
    expect(wrapper.find(".erp-icon-picker__label").text()).toBe("");
    expect(wrapper.find(".erp-icon-picker__name").text()).toBe("users");
  });
});

describe("ErpIconPicker —— 打开面板能看到全部可选图标", () => {
  it("★ 点击触发器展开面板，候选格子数量 == 内置图标总数", async () => {
    const wrapper = mountPicker();
    await openPanel(wrapper);
    expect(panelItems().length).toBe(ICON_OPTIONS.length);
    expect(panelItems().length).toBeGreaterThan(30);
  });

  it("每个格子都带中文名，且当前值高亮", async () => {
    const wrapper = mountPicker({ modelValue: "user" });
    await openPanel(wrapper);

    const items = panelItems();
    expect(items.every((el) => el.textContent?.trim())).toBe(true);

    const active = document.body.querySelectorAll(
      ".erp-icon-picker__item.is-active"
    );
    expect(active.length).toBe(1);
    expect((active[0] as HTMLElement).dataset.iconName).toBe("user");
  });

  it("禁用状态下点击不展开面板", async () => {
    const wrapper = mountPicker({ disabled: true });
    await wrapper.find(".erp-icon-picker__trigger").trigger("click");
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(panelItems().length).toBe(0);
  });

  it("键盘回车也能展开（不只能用鼠标）", async () => {
    const wrapper = mountPicker();
    await wrapper.find(".erp-icon-picker__trigger").trigger("keydown.enter");
    await waitFor(
      () => document.body.querySelector(".gp-panel.is-open"),
      "面板展开"
    );
    expect(panelItems().length).toBe(ICON_OPTIONS.length);
  });
});

describe("ErpIconPicker —— 搜索", () => {
  it("按中文名筛（搜「用户」→ user）", async () => {
    const wrapper = mountPicker();
    await openPanel(wrapper);
    await search("用户");

    const names = panelItems().map((el) => el.dataset.iconName);
    expect(names).toContain("user");
    expect(names.length).toBeLessThan(ICON_OPTIONS.length);
  });

  it("按英文名筛（大小写不敏感：搜 USER 也能命中 user）", async () => {
    const wrapper = mountPicker();
    await openPanel(wrapper);
    await search("USER");
    expect(panelItems().map((el) => el.dataset.iconName)).toContain("user");
  });

  it("★ 搜「商品列表」能命中 商品（goods）", async () => {
    const wrapper = mountPicker();
    await openPanel(wrapper);
    await search("商品列表");
    expect(panelItems().map((el) => el.dataset.iconName)).toContain("goods");
  });

  it("★ 搜「订单列表」能命中 订单（order）", async () => {
    const wrapper = mountPicker();
    await openPanel(wrapper);
    await search("订单列表");
    expect(panelItems().map((el) => el.dataset.iconName)).toContain("order");
  });

  it("★ 搜「财务列表」能命中 财务（finance）", async () => {
    const wrapper = mountPicker();
    await openPanel(wrapper);
    await search("财务列表");
    expect(panelItems().map((el) => el.dataset.iconName)).toContain(
      "finance"
    );
  });

  it("搜不到时给出空态提示，而不是一片空白", async () => {
    const wrapper = mountPicker();
    await openPanel(wrapper);
    await search("绝对不存在的图标");

    expect(panelItems().length).toBe(0);
    expect(document.body.querySelector(".erp-icon-picker__empty")?.textContent)
      .toContain("没有匹配");
  });
});

describe("ErpIconPicker —— 选择与清空", () => {
  it("★ 点选候选格 → emit update:modelValue + change，值为存库名", async () => {
    const wrapper = mountPicker();
    await openPanel(wrapper);

    const target = document.body.querySelector<HTMLElement>(
      '.erp-icon-picker__item[data-icon-name="shopping-cart"]'
    );
    expect(target, "面板里应有「订单」图标").toBeTruthy();
    target!.click();
    await nextTick();

    expect(wrapper.emitted("update:modelValue")?.[0]).toEqual([
      "shopping-cart",
    ]);
    expect(wrapper.emitted("change")?.[0]).toEqual(["shopping-cart"]);
  });

  it("点选后会自动收起面板", async () => {
    const wrapper = mountPicker();
    await openPanel(wrapper);

    document.body
      .querySelector<HTMLElement>(
        '.erp-icon-picker__item[data-icon-name="home"]'
      )!
      .click();
    // 收起有 190ms 的退场动画，等节点真正被摘除再断言
    await waitFor(
      () => !document.body.querySelector(".gp-panel"),
      "面板收起"
    );
    expect(document.body.querySelector(".gp-panel")).toBeNull();
  });

  it("★ 刚好在展开动画没跑完时就点选，也能正常收起", async () => {
    const wrapper = mountPicker();
    // 只等节点挂上（.gp-panel 出现）、不等 is-open —— 模拟展开动画进行中点选
    await wrapper.find(".erp-icon-picker__trigger").trigger("click");
    await waitFor(() => document.body.querySelector(".gp-panel"), "面板挂载");
    document.body
      .querySelector<HTMLElement>(
        '.erp-icon-picker__item[data-icon-name="home"]'
      )!
      .click();
    await waitFor(
      () => !document.body.querySelector(".gp-panel"),
      "动画中点选也能收起"
    );
    expect(document.body.querySelector(".gp-panel")).toBeNull();
  });

  it("★ 清空按钮 emit 空字符串，且不展开面板", async () => {
    const wrapper = mountPicker({ modelValue: "cog" });
    await wrapper.find(".erp-icon-picker__clear").trigger("click");
    await new Promise((resolve) => setTimeout(resolve, 80));

    expect(wrapper.emitted("update:modelValue")?.[0]).toEqual([""]);
    expect(wrapper.emitted("change")?.[0]).toEqual([""]);
    expect(panelItems().length).toBe(0);
  });

  it("clearable=false 时不显示清空按钮", () => {
    const wrapper = mountPicker({ modelValue: "cog", clearable: false });
    expect(wrapper.find(".erp-icon-picker__clear").exists()).toBe(false);
  });
});
