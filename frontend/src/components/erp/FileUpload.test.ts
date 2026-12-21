import { describe, it, expect, afterEach, vi } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import ElementPlus, { ElMessage } from "element-plus";
import FileUpload from "@/components/erp/FileUpload.vue";

/**
 * ★ FileUpload 只负责三件事：
 *   1) 把外部的「文件地址」（value / modelValue）同步成 el-upload 的文件列表；
 *   2) 把上传响应里的地址抽出来 emit 出去；
 *   3) 上传前做大小校验、超限时给提示。
 *   Element Plus 自己的行为（拖拽、进度条、真正的 XHR）不在测试范围内。
 *
 *   ★ 坑 1：Element Plus 的 el-upload 把 on-success / on-remove / on-exceed /
 *     before-upload 全部声明成了 **prop**（不是 emit），
 *     所以 `upload.vm.$emit("success")` 根本不会触发回调，
 *     必须从 `upload.vm.$props.xxx` 取出函数再手动调用。
 *     这样既能测到「组件确实把 handler 挂到了 el-upload 上」，又能测到逻辑本身。
 *
 *   ★ 坑 2：组件里的提示走的是 `ElMessage.error(...)`，
 *     用 `vi.spyOn(ElMessage, "error")` 就能拦住，不必去 body 里翻 message 节点
 *     （Element Plus 的 message 是 teleport 出去的，还带动画，DOM 断言很脆）。
 *
 *   ★ 坑 3：jsdom 的 File.size 就是内容字节数，
 *     所以造「超大文件」直接算字节数传进去就行，不用真的申请内存。
 */

let wrappers: VueWrapper<any>[] = [];

/** el-upload 的回调 prop（Element Plus 声明成 prop 而不是 emit） */
interface UploadProps {
  $props: {
    action: string;
    accept: string;
    limit: number;
    multiple: boolean;
    disabled: boolean;
    listType: string;
    fileList: Array<{ name: string; url: string; status: string; uid: string }>;
    /** beforeUpload 收到的是原始 File 对象（大小校验 + 类型校验都用它） */
    beforeUpload: (file: { size: number; name?: string; type?: string }) => boolean;
    onSuccess: (response: unknown, file: unknown) => void;
    onRemove: (file: unknown) => void;
    onExceed: (files: unknown[]) => void;
    onError: (error: unknown) => void;
  };
}

/** 组件自己的 props 类型（和 defineProps 对齐，测试里传参用） */
interface FileUploadProps {
  action: string;
  value?: string | unknown[];
  modelValue?: string | unknown[];
  limit?: number;
  fileSize?: number;
  accept?: string;
  listType?: "text" | "picture" | "picture-card";
  disabled?: boolean;
  tip?: string;
}

/** 上传成功事件带出去的负载 */
interface SuccessPayload {
  response: unknown;
  file: unknown;
  url: string;
}

/** ElMessage 的返回值在测试里用不到，桩成一个只有 close 的对象即可 */
const messageStub = { close: () => {} };

/** 统一的挂载入口：登记 wrapper 以便 afterEach 卸载 */
function mountUpload(props: Partial<FileUploadProps> = {}) {
  const wrapper = mount(FileUpload, {
    props: { action: "/v1/admin/files/upload", ...props },
    global: { plugins: [ElementPlus] },
    attachTo: document.body,
  });
  wrappers.push(wrapper);
  return wrapper;
}

/** 取出内部 el-upload 的 props（含组件挂上去的回调） */
function uploadOf(wrapper: VueWrapper<any>): UploadProps {
  return wrapper.findComponent({ name: "ElUpload" }).vm as unknown as UploadProps;
}

/** 渲染出来的文件列表（el-upload 的 list） */
function listItems(wrapper: VueWrapper<any>) {
  return wrapper.findAll(".el-upload-list__item");
}

/** 取某个事件第一次 emit 出去的第一个参数 */
function firstEmit(wrapper: VueWrapper<any>, event: string): unknown {
  const emitted = wrapper.emitted(event);
  return emitted && emitted.length ? emitted[0][0] : undefined;
}

/** 取某个事件第一次 emit 出去的第一个参数（收窄成指定类型） */
function firstEmitAs<T>(wrapper: VueWrapper<any>, event: string): T | undefined {
  const emitted = wrapper.emitted(event);
  return emitted && emitted.length ? (emitted[0][0] as T) : undefined;
}

afterEach(() => {
  wrappers.forEach((wrapper) => wrapper.unmount());
  wrappers = [];
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("FileUpload —— 外部值同步进文件列表", () => {
  it("value 是字符串时同步成一个文件条目", () => {
    const wrapper = mountUpload({ value: "/img/a.png" });
    const items = listItems(wrapper);
    expect(items.length).toBe(1);
    expect(items[0].text()).toContain("a.png");
  });

  it("★ 文件条目的 url / status / uid 都被正确组装", () => {
    const wrapper = mountUpload({ value: "/img/a.png" });
    const file = uploadOf(wrapper).$props.fileList[0];
    expect(file.name).toBe("a.png");
    expect(file.url).toBe("/img/a.png");
    expect(file.status).toBe("success");
    expect(file.uid).toContain("/img/a.png");
  });

  it("value 是数组时同步成多个条目", () => {
    const wrapper = mountUpload({ value: ["/img/a.png", "/img/b.png"] });
    const items = listItems(wrapper);
    expect(items.length).toBe(2);
    expect(items[0].text()).toContain("a.png");
    expect(items[1].text()).toContain("b.png");
  });

  it("value 是对象数组时取对象里的 url 字段", () => {
    const wrapper = mountUpload({ value: [{ url: "/img/a.png" }, { name: "b.png" }] });
    const files = uploadOf(wrapper).$props.fileList;
    expect(files.map((f) => f.url)).toEqual(["/img/a.png", "b.png"]);
  });

  it("★ modelValue 优先于 value（两种 v-model 写法同时给时以 modelValue 为准）", () => {
    const wrapper = mountUpload({ value: "/from-value.png", modelValue: "/from-model.png" });
    const files = uploadOf(wrapper).$props.fileList;
    expect(files.length).toBe(1);
    expect(files[0].url).toBe("/from-model.png");
  });

  it("只给 value（不给 modelValue）时用 value", () => {
    const wrapper = mountUpload({ value: "/from-value.png" });
    expect(uploadOf(wrapper).$props.fileList[0].url).toBe("/from-value.png");
  });

  it("外部 value 变化会同步进列表", async () => {
    const wrapper = mountUpload({ value: "/img/a.png" });
    await wrapper.setProps({ value: "/img/b.png" });
    expect(uploadOf(wrapper).$props.fileList[0].url).toBe("/img/b.png");
  });

  it("value 为空时列表为空", () => {
    const wrapper = mountUpload();
    expect(listItems(wrapper).length).toBe(0);
  });

  it("url 没有文件名时用「文件N」兜底", () => {
    const wrapper = mountUpload({ value: "/" });
    expect(uploadOf(wrapper).$props.fileList[0].name).toBe("文件1");
  });
});

describe("FileUpload —— 上传成功后把地址 emit 出去", () => {
  it("★ limit=1 时 emit 出去的是字符串地址", () => {
    const wrapper = mountUpload({ limit: 1 });
    uploadOf(wrapper).$props.onSuccess({ data: { url: "/img/a.png" } }, { name: "a.png" });

    expect(wrapper.emitted("update:modelValue")).toBeTruthy();
    expect(firstEmit(wrapper, "update:modelValue")).toBe("/img/a.png");
    // value 与 modelValue 两种 v-model 写法都要能收到
    expect(firstEmit(wrapper, "update:value")).toBe("/img/a.png");
  });

  it("★ 不同响应形状都能抽出地址", () => {
    const cases: Array<[unknown, string]> = [
      ["/direct/a.png", "/direct/a.png"],
      [{ url: "/a.png" }, "/a.png"],
      [{ fileUrl: "/b.png" }, "/b.png"],
      [{ path: "/c.png" }, "/c.png"],
      [{ data: { url: "/d.png" } }, "/d.png"],
      [{ data: { fileUrl: "/e.png" } }, "/e.png"],
      [{ data: { path: "/f.png" } }, "/f.png"],
      [{ data: { data: { url: "/g.png" } } }, "/g.png"],
      [{ data: "/h.png" }, "/h.png"],
    ];
    cases.forEach(([response, expected]) => {
      const wrapper = mountUpload({ limit: 1 });
      uploadOf(wrapper).$props.onSuccess(response, { name: "x.png" });
      expect(firstEmit(wrapper, "update:modelValue")).toBe(expected);
      wrapper.unmount();
    });
  });

  it("★ 响应里没有地址时退回用 file.url / file.name", () => {
    const wrapper = mountUpload({ limit: 1 });
    uploadOf(wrapper).$props.onSuccess({}, { url: "/fallback.png" });
    expect(firstEmit(wrapper, "update:modelValue")).toBe("/fallback.png");
  });

  it("★ limit>1 时 emit 出去的是地址数组（保留已有地址）", () => {
    const wrapper = mountUpload({ limit: 3, value: ["/img/old.png"] });
    uploadOf(wrapper).$props.onSuccess({ url: "/img/new.png" }, { name: "new.png" });
    expect(firstEmit(wrapper, "update:modelValue")).toEqual([
      "/img/old.png",
      "/img/new.png",
    ]);
  });

  it("上传成功同时抛出 success 事件，带上抽出来的 url", () => {
    const wrapper = mountUpload({ limit: 1 });
    const file = { name: "a.png" };
    uploadOf(wrapper).$props.onSuccess({ url: "/img/a.png" }, file);

    const payload = firstEmitAs<SuccessPayload>(wrapper, "success");
    expect(payload).toBeTruthy();
    expect(payload?.url).toBe("/img/a.png");
    expect(payload?.file).toBe(file);
  });
});

describe("FileUpload —— 删除与超限", () => {
  it("★ limit=1 时删除后 emit 空串", () => {
    const wrapper = mountUpload({ limit: 1, value: "/img/a.png" });
    uploadOf(wrapper).$props.onRemove({ url: "/img/a.png", name: "a.png" });
    expect(firstEmit(wrapper, "update:modelValue")).toBe("");
  });

  it("★ limit>1 时删除后 emit 去掉该地址的数组", () => {
    const wrapper = mountUpload({
      limit: 3,
      value: ["/img/a.png", "/img/b.png", "/img/c.png"],
    });
    uploadOf(wrapper).$props.onRemove({ url: "/img/b.png", name: "b.png" });
    expect(firstEmit(wrapper, "update:modelValue")).toEqual([
      "/img/a.png",
      "/img/c.png",
    ]);
  });

  it("删除同时抛出 remove 事件", () => {
    const wrapper = mountUpload({ limit: 1, value: "/img/a.png" });
    const file = { url: "/img/a.png", name: "a.png" };
    uploadOf(wrapper).$props.onRemove(file);
    expect(wrapper.emitted("remove")).toBeTruthy();
    expect(firstEmit(wrapper, "remove")).toBe(file);
  });

  it("★ 超出数量限制时提示「最多只能上传 N 个文件」", () => {
    const warning = vi.spyOn(ElMessage, "warning").mockImplementation(() => messageStub);
    const wrapper = mountUpload({ limit: 2 });
    uploadOf(wrapper).$props.onExceed([{ name: "a.png" }]);
    expect(warning).toHaveBeenCalledTimes(1);
    expect(warning.mock.calls[0][0]).toContain("最多只能上传 2 个文件");
  });

  it("上传失败时给出错误提示", () => {
    const error = vi.spyOn(ElMessage, "error").mockImplementation(() => messageStub);
    const wrapper = mountUpload();
    uploadOf(wrapper).$props.onError(new Error("boom"));
    expect(error).toHaveBeenCalledWith("文件上传失败");
  });
});

describe("FileUpload —— 上传前校验", () => {
  it("★ 超过 fileSize 上限的文件被拦下并提示", () => {
    const error = vi.spyOn(ElMessage, "error").mockImplementation(() => messageStub);
    const wrapper = mountUpload({ fileSize: 1 });
    const beforeUpload = uploadOf(wrapper).$props.beforeUpload;

    // 上限 = 1MB = 1024 * 1024 字节，超过 1 字节就该拦
    expect(beforeUpload({ size: 1024 * 1024 + 1 })).toBe(false);
    expect(error).toHaveBeenCalledWith("文件大小不能超过 1MB");
  });

  it("★ 大小正好等于上限时放行（只有严格大于才拦）", () => {
    const wrapper = mountUpload({ fileSize: 1 });
    expect(uploadOf(wrapper).$props.beforeUpload({ size: 1024 * 1024 })).toBe(true);
  });

  it("普通文件放行", () => {
    const wrapper = mountUpload({ fileSize: 10 });
    expect(uploadOf(wrapper).$props.beforeUpload({ size: 1024 })).toBe(true);
  });

  it("fileSize 换算成字节上限（1MB / 2MB）", () => {
    const one = mountUpload({ fileSize: 1 });
    expect(uploadOf(one).$props.beforeUpload({ size: 1024 * 1024 + 1 })).toBe(false);
    expect(uploadOf(one).$props.beforeUpload({ size: 1024 * 1024 })).toBe(true);

    const two = mountUpload({ fileSize: 2 });
    expect(uploadOf(two).$props.beforeUpload({ size: 1024 * 1024 + 1 })).toBe(true);
    expect(uploadOf(two).$props.beforeUpload({ size: 2 * 1024 * 1024 + 1 })).toBe(false);
  });

  it("accept 透传给文件选择框", () => {
    const wrapper = mountUpload({ accept: ".png,.jpg" });
    expect(uploadOf(wrapper).$props.accept).toBe(".png,.jpg");
    expect(wrapper.find('input[type="file"]').attributes("accept")).toBe(".png,.jpg");
  });

  it("★ accept 为空时不做类型校验，什么文件都放行", () => {
    const wrapper = mountUpload();
    expect(
      uploadOf(wrapper).$props.beforeUpload({
        size: 100,
        name: "a.exe",
        type: "application/x-msdownload",
      })
    ).toBe(true);
  });

  it("★ .pdf 后缀规则：扩展名对得上就放行", () => {
    const wrapper = mountUpload({ accept: ".pdf" });
    expect(
      uploadOf(wrapper).$props.beforeUpload({
        size: 100,
        name: "报表.pdf",
        type: "application/pdf",
      })
    ).toBe(true);
  });

  it("★ 后缀对不上时被拦下并提示", () => {
    const error = vi.spyOn(ElMessage, "error").mockImplementation(() => messageStub);
    const wrapper = mountUpload({ accept: ".pdf" });
    const beforeUpload = uploadOf(wrapper).$props.beforeUpload;

    expect(
      beforeUpload({ size: 100, name: "a.exe", type: "application/x-msdownload" })
    ).toBe(false);
    expect(error).toHaveBeenCalledWith("只允许上传 .pdf 类型的文件");
  });

  it("★ image/* 通配规则：image 开头的 MIME 都放行", () => {
    const wrapper = mountUpload({ accept: "image/*" });
    const beforeUpload = uploadOf(wrapper).$props.beforeUpload;

    expect(beforeUpload({ size: 100, name: "a.png", type: "image/png" })).toBe(true);
    expect(beforeUpload({ size: 100, name: "a.jpg", type: "image/jpeg" })).toBe(true);
    expect(beforeUpload({ size: 100, name: "a.pdf", type: "application/pdf" })).toBe(false);
  });

  it("★ 精确 MIME 规则：type 必须完全一致", () => {
    const wrapper = mountUpload({ accept: "application/pdf" });
    const beforeUpload = uploadOf(wrapper).$props.beforeUpload;

    expect(beforeUpload({ size: 100, name: "a.pdf", type: "application/pdf" })).toBe(true);
    expect(
      beforeUpload({ size: 100, name: "a.doc", type: "application/msword" })
    ).toBe(false);
  });

  it("★ 大小写不敏感（accept、文件名、MIME 都不区分大小写）", () => {
    const suffix = mountUpload({ accept: ".PDF" });
    expect(
      uploadOf(suffix).$props.beforeUpload({
        size: 100,
        name: "报表.PDF",
        type: "application/pdf",
      })
    ).toBe(true);

    const wildcard = mountUpload({ accept: "IMAGE/*" });
    expect(
      uploadOf(wildcard).$props.beforeUpload({
        size: 100,
        name: "a.PNG",
        type: "IMAGE/PNG",
      })
    ).toBe(true);

    const mime = mountUpload({ accept: "APPLICATION/PDF" });
    expect(
      uploadOf(mime).$props.beforeUpload({
        size: 100,
        name: "a.pdf",
        type: "application/pdf",
      })
    ).toBe(true);
  });

  it("★ 多个规则逗号分隔，命中任意一条即可", () => {
    const wrapper = mountUpload({ accept: ".png,.jpg" });
    const beforeUpload = uploadOf(wrapper).$props.beforeUpload;

    expect(beforeUpload({ size: 100, name: "a.png", type: "image/png" })).toBe(true);
    expect(beforeUpload({ size: 100, name: "a.jpg", type: "image/jpeg" })).toBe(true);
    expect(beforeUpload({ size: 100, name: "a.gif", type: "image/gif" })).toBe(false);
  });

  it("★ 类型不符时不会发起上传（不触发成功回调、v-model 不变）", () => {
    const error = vi.spyOn(ElMessage, "error").mockImplementation(() => messageStub);
    const wrapper = mountUpload({ accept: ".pdf", limit: 1 });
    const beforeUpload = uploadOf(wrapper).$props.beforeUpload;

    expect(
      beforeUpload({ size: 100, name: "a.exe", type: "application/x-msdownload" })
    ).toBe(false);
    // 上传被拦下 → 后面 onSuccess 不会发生 → 组件不会 emit 任何值
    expect(wrapper.emitted("update:modelValue")).toBeFalsy();
    expect(wrapper.emitted("update:value")).toBeFalsy();
    expect(wrapper.emitted("success")).toBeFalsy();
    expect(error).toHaveBeenCalledTimes(1);
  });

  it("★ 用真实的 File 对象校验类型同样生效", () => {
    const wrapper = mountUpload({ accept: ".pdf" });
    const beforeUpload = uploadOf(wrapper).$props.beforeUpload;

    const good = new File(["x"], "报表.pdf", { type: "application/pdf" });
    const bad = new File(["x"], "病毒.exe", { type: "application/x-msdownload" });

    expect(beforeUpload(good)).toBe(true);
    expect(beforeUpload(bad)).toBe(false);
  });

  it("★ 大小与类型同时不合法时，先报大小错误", () => {
    const error = vi.spyOn(ElMessage, "error").mockImplementation(() => messageStub);
    const wrapper = mountUpload({ accept: ".pdf", fileSize: 1 });
    const beforeUpload = uploadOf(wrapper).$props.beforeUpload;

    expect(
      beforeUpload({
        size: 1024 * 1024 + 1,
        name: "a.exe",
        type: "application/x-msdownload",
      })
    ).toBe(false);
    expect(error).toHaveBeenCalledWith("文件大小不能超过 1MB");
  });
});

describe("FileUpload —— 其它透传", () => {
  it("limit / multiple 透传给 el-upload", () => {
    const single = mountUpload({ limit: 1 });
    expect(uploadOf(single).$props.limit).toBe(1);
    expect(uploadOf(single).$props.multiple).toBe(false);

    const multi = mountUpload({ limit: 3 });
    expect(uploadOf(multi).$props.multiple).toBe(true);
  });

  it("disabled 透传给 el-upload", () => {
    const wrapper = mountUpload({ disabled: true });
    expect(uploadOf(wrapper).$props.disabled).toBe(true);
  });

  it("action 透传给 el-upload", () => {
    const wrapper = mountUpload({ action: "/v1/admin/files/upload" });
    expect(uploadOf(wrapper).$props.action).toBe("/v1/admin/files/upload");
  });

  it("tip 文案渲染出来", () => {
    const wrapper = mountUpload({ tip: "只能上传 10MB 以内的文件" });
    expect(wrapper.find(".file-upload__tip").text()).toBe("只能上传 10MB 以内的文件");
  });

  it("没传 tip 时不渲染提示区", () => {
    const wrapper = mountUpload();
    expect(wrapper.find(".file-upload__tip").exists()).toBe(false);
  });
});
