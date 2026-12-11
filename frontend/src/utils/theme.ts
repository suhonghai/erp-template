/**
 * 主题色 / 主题色场工具
 *
 * ★ 背景：早期版本的「主题风格」只切换 body 上的 class（erp-theme-xxx），
 *   但仓库里并没有对应的 CSS，实际点了一点变化都没有。
 *   这里改成真正生效的做法：直接改 Element Plus 的 CSS 变量
 *   （--el-color-primary 及其 light-3…light-9 / dark-2 派生色）。
 *
 * ★ 派生规则与 Element Plus 源码一致：light-N = 主色与白色按 N*10% 混合，
 *   dark-2 = 主色与黑色按 20% 混合。
 *
 * ★ 第二阶段（主题与视觉体系联动）：
 *   光改主色只是「按钮变色」，底板渐变 / 侧边栏 / 卡片色场都不动 —— 观感上
 *   就是「换了色但没换衣服」。所以这里把 ThemePreset 扩成**完整主题方案**：
 *   除了主色，还带一整套配套色场（底板弥散渐变的四色 + 边缘色斑 +
 *   侧边栏玻璃染色 + 卡片高光 + 选中胶囊底色）。
 *   切换主题时 applyTheme() 会把整套色场写进 :root 的 CSS 变量，
 *   aurora.scss / glass.scss 全部从变量取值 —— 一处切换，处处生效。
 */

export interface ThemeField {
  /** 底板基底色（html 背景） */
  base: string
  /** 弥散色场的四色（对应 aurora.scss 的 rose / amber / teal / mint） */
  spots: [string, string, string, string]
  /**
   * ★ 整屏线性色场（四色）—— 铺满整个视口的「底色浸润」。
   *   四团径向色斑只能覆盖四角，画面中央会塌成基色（看起来就是一片白）。
   *   这一层是一条**铺满整屏**的线性渐变，保证任何位置都有颜色在流动。
   *
   * ★ 四色在色相上刻意「轮转一圈」（玫瑰 → 琥珀 → 靛蓝 → 薄荷 → 玫瑰），
   *   中间不留米白 —— 中间那一段最容易被看成「一片白」。
   *   alpha 控制在 0.28~0.40：再浓就会把正文压到 4.5:1 以下。
   */
  wash: [string, string, string, string]
  /** 左侧边缘色斑 —— 侧边栏背后那一竖条，玻璃才有东西可折射 */
  edge: string
  /** 侧边栏玻璃的染色 */
  sideTint: string
  /** 卡片高光色（.erp-glass-card 的环境光层） */
  cardGlow: string
  /** 选中胶囊的底色 —— 比主色更深，保证「白字」对比度 ≥ 4.5:1 */
  activeBg: string
}

export interface ThemePreset {
  name: string
  label: string
  /** 面板里的一句话说明 */
  desc: string
  primary: string
  field: ThemeField
}

/**
 * 内置主题风格（名字沿用 default / green / glory，避免旧配置失效）
 * ★ default = 柔光靛蓝 #4263eb，与 styles/element-variables.scss 里的
 *   --el-color-primary 保持一致 —— 两边不一致的话，首屏会闪一下旧色。
 */
export const THEME_PRESETS: ThemePreset[] = [
  {
    name: "default",
    label: "柔光靛蓝",
    desc: "玫瑰 / 琥珀 / 青 / 薄荷",
    primary: "#4263eb",
    field: {
      base: "#f1f3fa",
      spots: [
        "rgba(238, 150, 181, 0.68)",
        "rgba(250, 200, 143, 0.64)",
        "rgba(140, 213, 226, 0.66)",
        "rgba(165, 226, 190, 0.62)",
      ],
      // ★ 整屏色场：四色沿对角线轮转铺满整个视口，
      //   让底板「整屏有颜色在流动」，而不是四角有、中间白。
      //   ★ 中间一格改用靛蓝（不再是米白）—— 中间白正是「塌掉」的那一段。
      wash: [
        "rgba(238, 150, 181, 0.40)", // 玫瑰（左上）
        "rgba(250, 200, 143, 0.36)", // 琥珀（右上）
        "rgba(168, 196, 255, 0.34)", // 靛蓝（中央 —— 不留白）
        "rgba(140, 214, 190, 0.38)", // 薄荷（左下）
      ],
      edge: "rgba(150, 176, 255, 0.90)",
      sideTint: "rgba(66, 99, 235, 0.20)",
      cardGlow: "rgba(66, 99, 235, 0.12)",
      // #4263eb 配白字是 4.98:1，再压深一点留出余量
      activeBg: "#3a56d8",
    },
  },
  {
    name: "green",
    label: "绿荫草场",
    desc: "苔绿 / 柠檬 / 米白 / 薄荷",
    primary: "#00b96b",
    field: {
      base: "#eff7f1",
      spots: [
        "rgba(122, 190, 120, 0.64)", // 苔绿
        "rgba(233, 229, 138, 0.56)", // 柠檬
        "rgba(250, 244, 225, 0.66)", // 米白
        "rgba(140, 214, 190, 0.58)", // 薄荷
      ],
      wash: [
        "rgba(122, 190, 120, 0.38)", // 苔绿（左上）
        "rgba(233, 229, 138, 0.34)", // 柠檬（右上）
        "rgba(120, 200, 172, 0.34)", // 水青（中央 —— 不留白）
        "rgba(160, 220, 158, 0.36)", // 嫩绿（左下）
      ],
      edge: "rgba(126, 205, 150, 0.90)",
      sideTint: "rgba(0, 185, 107, 0.19)",
      cardGlow: "rgba(0, 185, 107, 0.12)",
      // #00b96b 配白字只有 2.6:1 —— 胶囊必须用更深的绿
      activeBg: "#03875a",
    },
  },
  {
    name: "glory",
    label: "荣耀典藏",
    desc: "金 / 琥珀 / 黛蓝 / 绛红",
    primary: "#c9a227",
    field: {
      base: "#f7f2e7",
      spots: [
        "rgba(214, 175, 80, 0.58)", // 金
        "rgba(235, 160, 70, 0.54)", // 琥珀
        "rgba(74, 96, 146, 0.42)", // 黛蓝
        "rgba(178, 66, 78, 0.38)", // 绛红
      ],
      wash: [
        "rgba(214, 175, 80, 0.38)", // 金（左上）
        "rgba(235, 160, 70, 0.34)", // 琥珀（右上）
        "rgba(120, 140, 190, 0.32)", // 黛蓝（中央 —— 不留白）
        "rgba(178, 66, 78, 0.30)", // 绛红（左下）
      ],
      edge: "rgba(219, 190, 132, 0.90)",
      sideTint: "rgba(201, 162, 39, 0.22)",
      cardGlow: "rgba(201, 162, 39, 0.14)",
      // 金色配白字只有 2.4:1 —— 胶囊改用深古铜
      activeBg: "#8a6a12",
    },
  },
]

const STORAGE_KEY = "erp-theme"

/** #rrggbb → [r, g, b] */
function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  const full = value.length === 3 ? value.split("").map((c) => c + c).join("") : value;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function toHex(rgb: [number, number, number]): string {
  return (
    "#" + rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")
  );
}

/** 按比例把两个颜色混合（weight 是第二个颜色的占比） */
function mix(colorA: string, colorB: string, weight: number): string {
  const a = hexToRgb(colorA);
  const b = hexToRgb(colorB);
  return toHex([
    a[0] + (b[0] - a[0]) * weight,
    a[1] + (b[1] - a[1]) * weight,
    a[2] + (b[2] - a[2]) * weight,
  ]);
}

/** 任意颜色 → [r, g, b, a]（支持 #rgb / #rrggbb / rgb() / rgba()） */
function parseColor(color: string): [number, number, number, number] {
  const value = color.trim();
  if (value.startsWith("#")) {
    const [r, g, b] = hexToRgb(value);
    return [r, g, b, 1];
  }
  const match = value.match(
    /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.%]+))?\s*\)/
  );
  if (match) {
    return [
      Number(match[1]),
      Number(match[2]),
      Number(match[3]),
      match[4] === undefined ? 1 : Number(match[4].replace("%", "")) / 100,
    ];
  }
  return [255, 255, 255, 1];
}

/** 把颜色的 alpha 乘一个系数（用于生成「第二组更淡的色斑」） */
function scaleAlpha(color: string, factor: number): string {
  const [r, g, b, a] = parseColor(color);
  const alpha = Math.round(a * factor * 1000) / 1000;
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha})`;
}

/**
 * 应用主色到整个文档（Element Plus 的按钮、链接、选中态、标签都会跟着变）。
 * @param primary 形如 #409eff
 */
export function applyPrimaryColor(primary: string): void {
  const root = document.documentElement;
  root.style.setProperty("--el-color-primary", primary);
  // ★ Element Plus 把 --el-color-primary-rgb 写死在 :root 里（形如 "64, 158, 255"），
  //   很多组件用它派生半透明色（rgba(var(--el-color-primary-rgb), .1) 之类）——
  //   不一起改的话，按钮 hover、边框、浅色背景这些还是旧颜色。
  const [r, g, b] = hexToRgb(primary);
  root.style.setProperty("--el-color-primary-rgb", `${r}, ${g}, ${b}`);
  for (let i = 1; i <= 9; i += 1) {
    // light-3 是浅色按钮/hover，light-9 是表头底色，全部按 Element 的比例派生
    root.style.setProperty(`--el-color-primary-light-${i}`, mix(primary, "#ffffff", i * 0.1));
  }
  root.style.setProperty("--el-color-primary-dark-2", mix(primary, "#000000", 0.2));
}

/**
 * ★ 把「整套色场」写进 :root 的 CSS 变量。
 *   aurora.scss（底板渐变 / 卡片高光）与 glass.scss（侧边栏玻璃）全部从这些变量取值，
 *   所以这里改一次，底板 / 侧边栏 / 卡片会一起跟着换。
 */
export function applyThemeField(field: ThemeField): void {
  const root = document.documentElement.style;
  // 底板
  root.setProperty("--erp-aurora-base", field.base);
  root.setProperty("--erp-aurora-rose", field.spots[0]);
  root.setProperty("--erp-aurora-amber", field.spots[1]);
  root.setProperty("--erp-aurora-teal", field.spots[2]);
  root.setProperty("--erp-aurora-mint", field.spots[3]);
  root.setProperty("--erp-aurora-edge", field.edge);
  // ★ 整屏色场（第三轮）：四色沿对角线铺满视口，
  //   解决「四角有颜色、中间一大片白」的问题。
  root.setProperty("--erp-aurora-wash-1", field.wash[0]);
  root.setProperty("--erp-aurora-wash-2", field.wash[1]);
  root.setProperty("--erp-aurora-wash-3", field.wash[2]);
  root.setProperty("--erp-aurora-wash-4", field.wash[3]);
  // 第二组更淡的色斑（给 backdrop-filter 提供结构，否则玻璃会退化成纯色板）
  root.setProperty("--erp-aurora-rose-2", scaleAlpha(field.spots[0], 0.55));
  root.setProperty("--erp-aurora-amber-2", scaleAlpha(field.spots[1], 0.52));
  root.setProperty("--erp-aurora-teal-2", scaleAlpha(field.spots[2], 0.54));
  root.setProperty("--erp-aurora-mint-2", scaleAlpha(field.spots[3], 0.54));
  // 侧边栏玻璃 + 卡片高光 + 选中胶囊
  root.setProperty("--erp-side-tint", field.sideTint);
  root.setProperty("--erp-card-glow", field.cardGlow);
  root.setProperty("--erp-side-active-bg", field.activeBg);
}

/**
 * ★ 主题切换的唯一入口：主色 + 色场一起换。
 *   （老代码只调 applyPrimaryColor，所以「切主题」只是按钮变了个色。）
 */
export function applyTheme(preset: ThemePreset): void {
  applyPrimaryColor(preset.primary);
  applyThemeField(preset.field);
}

/** 供页面持久化用：写回约定的那个 localStorage key */
export function saveThemePreference(preference: {
  name: string;
  layout: string;
  header: string;
  tabsBar: boolean | string;
}): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(preference));
}

/** 读取已保存的主题偏好（没有则返回 null） */
export function loadThemePreference(): {
  name?: string;
  layout?: string;
  header?: string;
  tabsBar?: boolean | string;
} | null {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    // 老版本存的对象可能字段不全或是别的形状 —— 只要不是对象就当没有
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** 按名字取预设（未知名字一律回落到第一个内置预设） */
export function getPreset(name?: string): ThemePreset {
  return THEME_PRESETS.find((item) => item.name === name) || THEME_PRESETS[0];
}

/**
 * 应用启动时恢复主题（主色 + 色场）。
 * main.ts 里调用一次 —— 否则刷新页面后主色会掉回默认蓝。
 */
export function restorePrimaryColor(): void {
  const saved = loadThemePreference();
  applyTheme(getPreset(saved?.name));
}

/** restorePrimaryColor 的语义化别名（主题 = 主色 + 色场） */
export const restoreTheme = restorePrimaryColor;
