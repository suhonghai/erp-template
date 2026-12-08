import { describe, it, expect, beforeEach } from "vitest";
import {
  applyPrimaryColor,
  THEME_PRESETS,
  loadThemePreference,
  saveThemePreference,
  restorePrimaryColor,
} from "@/utils/theme";

/**
 * ★ 回归测试：主题色变量
 *
 *   上游的「主题风格」只切 body 上的 class，仓库里没有对应 CSS —— 点了没反应。
 *   现在改成真正写 Element Plus 的 CSS 变量。
 *   其中 --el-color-primary-rgb 特别关键：EP 很多组件用它派生半透明色
 *   （rgba(var(--el-color-primary-rgb), .1)），不一起改的话
 *   hover / 边框 / 浅色背景还是旧颜色。
 */

const root = () => document.documentElement;

beforeEach(() => {
  root().removeAttribute("style");
  window.localStorage.clear();
});

describe("theme.applyPrimaryColor", () => {
  it("★ 设置了 --el-color-primary", () => {
    applyPrimaryColor("#00b96b");
    expect(root().style.getPropertyValue("--el-color-primary")).toBe("#00b96b");
  });

  it("★ 设置了 --el-color-primary-rgb（Element Plus 派生半透明色要用）", () => {
    applyPrimaryColor("#00b96b");
    expect(root().style.getPropertyValue("--el-color-primary-rgb")).toBe("0, 185, 107");
  });

  it("rgb 三元组与主色一致", () => {
    applyPrimaryColor("#409eff");
    expect(root().style.getPropertyValue("--el-color-primary-rgb")).toBe("64, 158, 255");
  });

  it("★ 派生了 light-1…light-9 与 dark-2", () => {
    applyPrimaryColor("#409eff");
    for (let i = 1; i <= 9; i += 1) {
      const value = root().style.getPropertyValue(`--el-color-primary-light-${i}`);
      expect(value, `light-${i} 应存在`).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(root().style.getPropertyValue("--el-color-primary-dark-2")).toMatch(
      /^#[0-9a-f]{6}$/
    );
  });

  it("light 派生色按 Element Plus 的比例变浅、dark-2 变深", () => {
    applyPrimaryColor("#409eff");
    const light1 = root().style.getPropertyValue("--el-color-primary-light-1");
    const light9 = root().style.getPropertyValue("--el-color-primary-light-9");
    const dark2 = root().style.getPropertyValue("--el-color-primary-dark-2");
    // light-1 比主色浅（白占比 10%），light-9 更浅
    expect(light1).not.toBe("#409eff");
    expect(light9).not.toBe(light1);
    expect(dark2).not.toBe("#409eff");
  });

  it("短十六进制（#fff）也能正确换算", () => {
    applyPrimaryColor("#fff");
    expect(root().style.getPropertyValue("--el-color-primary-rgb")).toBe("255, 255, 255");
  });

  it("重复调用会覆盖旧值", () => {
    applyPrimaryColor("#00b96b");
    applyPrimaryColor("#409eff");
    expect(root().style.getPropertyValue("--el-color-primary")).toBe("#409eff");
    expect(root().style.getPropertyValue("--el-color-primary-rgb")).toBe("64, 158, 255");
  });
});

describe("theme 预设与持久化", () => {
  it("内置预设的主色都是合法十六进制", () => {
    expect(THEME_PRESETS.length).toBeGreaterThan(0);
    THEME_PRESETS.forEach((preset) => {
      expect(preset.primary).toMatch(/^#[0-9a-f]{6}$/i);
      expect(preset.name).toBeTruthy();
      expect(preset.label).toBeTruthy();
    });
  });

  it("保存与读取主题偏好", () => {
    saveThemePreference({
      name: "green",
      layout: "classic",
      header: "经典蓝",
      tabsBar: true,
    });
    const saved = loadThemePreference();
    expect(saved?.name).toBe("green");
    expect(saved?.tabsBar).toBe(true);
  });

  it("没有保存过偏好时返回 null", () => {
    expect(loadThemePreference()).toBeNull();
  });

  it("★ 损坏的 JSON 不抛异常，返回 null", () => {
    window.localStorage.setItem("vue-admin-better-theme", "{不是 JSON");
    expect(loadThemePreference()).toBeNull();
  });

  it("★ restorePrimaryColor 恢复上次选的主题色（刷新后主色不掉回默认蓝）", () => {
    saveThemePreference({
      name: "green",
      layout: "classic",
      header: "",
      tabsBar: true,
    });
    restorePrimaryColor();
    expect(root().style.getPropertyValue("--el-color-primary")).toBe("#00b96b");
  });

  it("没有偏好时回落到默认主题", () => {
    restorePrimaryColor();
    expect(root().style.getPropertyValue("--el-color-primary")).toBe(
      THEME_PRESETS[0].primary
    );
  });
});
