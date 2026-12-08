/**
 * ★ 测试环境准备
 *
 *   jsdom 不实现的东西（matchMedia / ResizeObserver / IntersectionObserver /
 *   URL.createObjectURL）Element Plus 组件在渲染时会直接抛错，
 *   所以统一在这里补上最小可用实现。
 *
 *   原则：**只补环境缺失的能力，不 mock 被测逻辑**。
 *   这里 mock 的全是浏览器 API，业务代码一行都没动。
 */
import { afterEach, beforeEach, vi } from "vitest";

/* ------------------------------------------------------------------ *
 *  matchMedia —— Element Plus 的 breakpoints / el-col 依赖它
 * ------------------------------------------------------------------ */
if (!window.matchMedia) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

/* ------------------------------------------------------------------ *
 *  ResizeObserver —— el-table / el-input / el-autocomplete 依赖它
 * ------------------------------------------------------------------ */
if (!("ResizeObserver" in globalThis)) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  (globalThis as any).ResizeObserver = ResizeObserverMock;
}

/* ------------------------------------------------------------------ *
 *  IntersectionObserver —— el-table 的懒加载 / el-tooltip 依赖它
 * ------------------------------------------------------------------ */
if (!("IntersectionObserver" in globalThis)) {
  class IntersectionObserverMock {
    readonly root = null;
    readonly rootMargin = "";
    readonly thresholds: number[] = [];
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  }
  (globalThis as any).IntersectionObserver = IntersectionObserverMock;
}

/* ------------------------------------------------------------------ *
 *  URL.createObjectURL —— xlsx 工具导出文件时需要
 * ------------------------------------------------------------------ */
if (!window.URL.createObjectURL) {
  window.URL.createObjectURL = vi.fn(() => "blob:mock-url");
}
if (!window.URL.revokeObjectURL) {
  window.URL.revokeObjectURL = vi.fn();
}

/* ------------------------------------------------------------------ *
 *  清理 —— 每个用例之间不能互相污染
 * ------------------------------------------------------------------ */
beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.clearAllMocks();
  // 兜底：某些用例会改 document.documentElement 上的 CSS 变量
  document.documentElement.removeAttribute("style");
});
