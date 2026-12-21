import { describe, expect, it, vi, beforeEach } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent, h, onMounted } from "vue";
import RichTextEditor from "./RichTextEditor.vue";

/**
 * ★ wangEditor 在 jsdom 里挂不起来（依赖 getSelection / Range 等浏览器 API），
 *   所以这里 mock 掉 @wangeditor/editor-for-vue，只测**我们自己的封装逻辑**：
 *   v-model 同步、disabled/readonly 传递、对外方法的读写。
 *
 *   mock 的 Editor 会在 mounted 时把 mockEditor 实例通过 onCreated 抛出来 ——
 *   这跟真实 wangEditor 的行为一致。
 */
const { mockEditor } = vi.hoisted(() => {
  const editor = {
    html: "",
    getHtml: () => editor.html,
    setHtml: (value: string) => {
      editor.html = value;
    },
    enable: vi.fn(),
    disable: vi.fn(),
    destroy: vi.fn(),
  };
  return { mockEditor: editor };
});

vi.mock("@wangeditor/editor-for-vue", async () => {
  const { defineComponent, h, onMounted } = await import("vue");
  const Editor = defineComponent({
    name: "Editor",
    props: {
      modelValue: { type: String, default: "" },
      mode: { type: String, default: "default" },
      defaultConfig: { type: Object, default: () => ({}) },
      style: { type: Object, default: () => ({}) },
    },
    emits: ["onCreated", "onChange", "onBlur", "onFocus"],
    setup(props, { emit }) {
      onMounted(() => emit("onCreated", mockEditor));
      return () => h("div", { class: "mock-editor", style: props.style }, props.modelValue);
    },
  });
  const Toolbar = defineComponent({
    name: "Toolbar",
    props: {
      editor: { type: Object, default: null },
      mode: { type: String, default: "default" },
      defaultConfig: { type: Object, default: () => ({}) },
    },
    setup() {
      return () => h("div", { class: "mock-toolbar" });
    },
  });
  return { Editor, Toolbar };
});

// 顶层 import 里的 defineComponent/h/onMounted 只为类型用，避免未使用告警
void defineComponent;
void h;
void onMounted;

describe("RichTextEditor", () => {
  beforeEach(() => {
    mockEditor.html = "";
    mockEditor.enable.mockClear();
    mockEditor.disable.mockClear();
    mockEditor.destroy.mockClear();
  });

  it("挂载后渲染出编辑区与工具栏", async () => {
    const wrapper = mount(RichTextEditor);
    // ★ Toolbar 有 v-if="editor" —— 实例是 Editor 的 onCreated 回调里赋的，
    //   那是 mounted 之后的一个 tick，所以这里要等一次渲染更新。
    await wrapper.vm.$nextTick();
    expect(wrapper.find(".mock-editor").exists()).toBe(true);
    expect(wrapper.find(".mock-toolbar").exists()).toBe(true);
  });

  it("placeholder 传进编辑器配置", () => {
    const wrapper = mount(RichTextEditor, { props: { placeholder: "写点什么" } });
    const editor = wrapper.findComponent({ name: "Editor" });
    expect(editor.props("defaultConfig")).toMatchObject({ placeholder: "写点什么" });
  });

  it("height 为数字时转成 px 字符串", () => {
    const wrapper = mount(RichTextEditor, { props: { height: 200 } });
    const editor = wrapper.findComponent({ name: "Editor" });
    expect((editor.props("style") as Record<string, string>).height).toBe("200px");
  });

  it("height 为字符串时原样使用", () => {
    const wrapper = mount(RichTextEditor, { props: { height: "50vh" } });
    const editor = wrapper.findComponent({ name: "Editor" });
    expect((editor.props("style") as Record<string, string>).height).toBe("50vh");
  });

  it("初始 modelValue 会灌进编辑器", () => {
    const wrapper = mount(RichTextEditor, { props: { modelValue: "<p>hello</p>" } });
    expect(mockEditor.html).toBe("<p>hello</p>");
  });

  it("外部 modelValue 变化时同步到编辑器", async () => {
    const wrapper = mount(RichTextEditor, { props: { modelValue: "<p>a</p>" } });
    await wrapper.setProps({ modelValue: "<p>b</p>" });
    expect(mockEditor.html).toBe("<p>b</p>");
  });

  it("value 写法优先于 modelValue", () => {
    mount(RichTextEditor, { props: { modelValue: "<p>model</p>", value: "<p>value</p>" } });
    expect(mockEditor.html).toBe("<p>value</p>");
  });

  it("暴露 getHtml / setHtml / clear 三个方法", async () => {
    const wrapper = mount(RichTextEditor);
    const vm = wrapper.vm as unknown as {
      getHtml: () => string;
      setHtml: (v: string) => void;
      clear: () => void;
    };

    vm.setHtml("<p>written</p>");
    expect(vm.getHtml()).toBe("<p>written</p>");

    vm.clear();
    expect(vm.getHtml()).toBe("");
  });

  it("setHtml 会同步触发 update:modelValue", async () => {
    const wrapper = mount(RichTextEditor);
    const vm = wrapper.vm as unknown as { setHtml: (v: string) => void };

    vm.setHtml("<p>x</p>");
    await wrapper.vm.$nextTick();

    expect(wrapper.emitted("update:modelValue")).toBeTruthy();
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["<p>x</p>"]);
  });

  it("disabled 为真时禁用编辑器", () => {
    mount(RichTextEditor, { props: { disabled: true } });
    expect(mockEditor.disable).toHaveBeenCalled();
  });

  it("readonly 为真时禁用编辑器", () => {
    mount(RichTextEditor, { props: { readonly: true } });
    expect(mockEditor.disable).toHaveBeenCalled();
  });

  it("默认状态启用编辑器", () => {
    mount(RichTextEditor);
    expect(mockEditor.enable).toHaveBeenCalled();
  });

  it("卸载时销毁编辑器实例", () => {
    const wrapper = mount(RichTextEditor);
    wrapper.unmount();
    expect(mockEditor.destroy).toHaveBeenCalled();
  });
});
