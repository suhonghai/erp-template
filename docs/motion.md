# 动效规范（ERP 前端）

> **目标读者：在本仓库继续开发前端页面的 AI Agent。**
> 这份文档只写「约定」，不讲实现细节 —— 实现看 `frontend/src/styles/motion.scss`。
>
> 配套文档：`frontend/AGENTS.md`（前端踩坑笔记）、`../docs/quality-gate.md`（六道闸门）。

---

## 0. 一句话原则

> **动效的唯一目的是「状态变化有反馈」，不是「让页面看起来高级」。**
> 用户点了按钮、表格换了数据、弹窗打开了 —— 这些**状态变化**应该有反馈；
> 用户什么都没做的时候，屏幕上**不应该有任何东西在动**。

企业后台系统的用户一天要在里面待几个小时。任何持续运动、重复入场、弹跳缩放的东西，
都会变成**疲劳源**，最后整个模块被用户无视。

> **材质（玻璃）≠ 动效。** 液态玻璃（§4）是**静态材质** —— 它不随时间变化，
> 所以既不受「减弱动态效果」影响，也不该往数据区铺。动效管「什么时候动」，玻璃管「长什么样」。

---

## 1. Token 表

所有动效参数集中在 `frontend/src/styles/motion.scss` 的 `:root` 里。
**组件里不允许写动画时长/缓动的字面量**，一律引用变量 —— 这样 token 表才是唯一事实来源。

### 1.1 时长

| 变量 | 值 | 用途 |
|---|---|---|
| `--motion-duration-instant` | `120ms` | 按压反馈（按钮 active） |
| `--motion-duration-fast` | `160ms` | hover / 颜色 / 边框变化 |
| `--motion-duration-base` | `200ms` | 常规进入、列表逐项进入 |
| `--motion-duration-slow` | `250ms` | 弹窗、抽屉这类大块内容 |

**硬性上限 250ms。** 超过 400ms 一律视为违规（那是营销页的节奏，用户会等得不耐烦）。

### 1.2 缓动

| 变量 | 值 | 用途 |
|---|---|---|
| `--motion-ease-out` | `cubic-bezier(0, 0, 0.2, 1)` | 离场、收尾、淡入 |
| `--motion-ease-standard` | `cubic-bezier(0.4, 0, 0.2, 1)` | 通用（颜色/边框/按压） |
| `--motion-ease-entrance` | `cubic-bezier(0.16, 1, 0.3, 1)` | 进入：快起慢收 |

**没有弹跳曲线。** `cubic-bezier` 的 y 值不要超过 1 —— 一旦回弹，用户会察觉到「被逗了一下」。

### 1.3 幅度

| 变量 | 值 | 用途 |
|---|---|---|
| `--motion-distance-sm` | `4px` | 表格行、列表项、按钮 |
| `--motion-distance-md` | `8px` | 查询区、空态、弹窗内容 |
| `--motion-scale-subtle` | `0.98` | 按压 / 进入时的最小缩放 |
| `--motion-stagger-step` | `20ms` | 列表逐项进入的间隔 |
| `--motion-stagger-max-items` | `8` | 最多错峰 8 项，超出同时出现 |

**位移永远 ≤ 8px，缩放永远 ≥ 0.98。** 幅度小到「几乎注意不到，但少了就觉得别扭」才是对的。

### 1.4 工具类

| 类名 | 效果 | 什么时候用 |
|---|---|---|
| `.motion-fade-in` | 淡入 200ms | 元素出现即可，不需要方向感 |
| `.motion-rise-in` | 上浮 4px + 淡入 200ms | 表格行、列表项、文件项 |
| `.motion-rise-in-lg` | 上浮 8px + 淡入 250ms | 查询区、空态等区块 |
| `.motion-scale-in` | 缩放 0.98→1 + 淡入 | 小面积元素（标签、下拉项） |
| `.motion-pressable` | 按下时缩到 0.98 | 按钮 |
| `.motion-flash-success` | 一次成功外扩光圈（600ms 内结束） | 操作成功的即时确认 |
| `.motion-stagger` | 子元素逐项错峰进入 | 列表容器 |
| `.motion-skeleton` | 骨架屏微光 | 自定义加载占位 |

---

## 2. 各类交互用哪种动效

| 场景 | 用什么 | 理由 |
|---|---|---|
| **列表进入**（表格换页、查询结果返回） | 行逐项 `rise-in`，错峰 20ms，**最多前 8 行** | 让用户感知「内容换了」。超过 8 行同时出现 —— 几十行逐行浮现是噪音 |
| **按钮反馈** | `.motion-pressable`（按下缩到 0.98，120ms） | 点击必须有物理确认。hover 不要动，Element Plus 已经处理了 hover 态 |
| **按钮 loading** | 用 `el-button` 自带的 `:loading` | 组件自带，不要自己加转圈动画 |
| **弹窗展开** | **用 Element Plus 自带的 `dialog-fade`，不要自己写** | 它的 300ms 淡入淡出已经很克制，重写只会更差 |
| **表格加载** | `v-loading`（Element Plus 自带遮罩）；骨架屏仅在**自绘列表**时用 `.motion-skeleton` | 遮罩能挡住旧数据，避免「旧数据被误读成新数据」 |
| **错误提示** | `ElMessage` / `el-alert` 自带动画；**不要 shake、不要闪红** | 错误是需要被读的文字，抖动会妨碍阅读 |
| **成功提示** | `ElMessage` + 可选 `.motion-flash-success` 一次性光圈 | 只在「无文字反馈」的纯图标场景才加光圈 |
| **下拉/弹层** | Element Plus 自带 transition | 同「弹窗展开」 |
| **表格溢出提示（tooltip）** | 本项目重设计的浅色玻璃卡 + 「镜头合焦」淡入（§4.7） | 默认黑色气泡在浅色后台里太突兀；动效只碰 opacity/filter，**不碰 transform**（popper 靠 inline transform 定位，动了就会飞） |
| **表单校验失败** | Element Plus 的错误文案淡入；**不要整个表单抖动** | 抖动会让用户丢失焦点 |
| **空态** | `.motion-rise-in-lg`（8px + 淡入） | 空态是状态变化，给一点存在感 |

---

## 3. 降级闸门：`prefers-reduced-motion`

**这是硬性要求，不是可选项。**

`motion.scss` 里已经写好全局兜底：系统开启「减弱动态效果」时，所有 `animation` /
`transition` 的时长被压到 1ms、延迟清零、循环次数归 1 —— 效果等价于「瞬间出现」。

**两个例外（刻意保留动画）：**

1. **加载指示器**（`el-loading` 的 spinner、本项目 `erp-loading-*`）—— 它表达「正在处理」，
   冻成静止的一圈反而让人以为卡死了。
2. **骨架屏**不保留微光动画（静止的灰块已经表达了「内容还没到」）。

**JS 驱动的动画必须自己判断**（CSS 媒体查询管不到）：

```ts
import { useReducedMotion } from "@/composables/useMotion";

const reduced = useReducedMotion();
if (!reduced.value) {
  // 才启动动画
}
```

`useMotion.ts` 里还有 `staggerDelay(index, step?, maxItems?)`，
用于 JS 计算错峰延迟 —— **记得传 `maxItems`**，否则 100 行的表会延迟 2 秒才显示完。

---

## 4. 液态玻璃（Liquid Glass）

> 借鉴自开源项目 [web-craft-pro](https://github.com/GitUser-Ov/web-craft-pro)（MIT）的
> `references/visual-tokens.md`：**半透明渐变填充 + 顶部高光棱 + 内阴影厚度感 +
> backdrop-filter 模糊与饱和度提升 + 主色染色的环境光**。
> 实现见 `frontend/src/styles/glass.scss`。

### 4.1 落点范围：玻璃只做「壳」，不做「内容」

| 位置 | 组件 | 玻璃类型 | 说明 |
|---|---|---|---|
| 顶栏 | `ErpTop` | 深色玻璃 | 横向布局的主导航条 |
| 侧边栏 | `ErpSide` | 深色玻璃 | 左侧固定栏，**折叠态同样成立** |
| 标签栏 | `ErpTabs` | 浅色玻璃 | 导航下方的多标签条 |
| 顶栏（纵向布局） | `ErpNav` | 浅色玻璃 | 原本就是 frost 玻璃，**已并入 `glass.scss` 统一材质**（原来各写一套参数） |

**不铺到**：表格、搜索表单、卡片内容区、弹窗内容 —— 理由见 §5 反例。

### 4.2 实现机制（四层）

0. **★ 壁纸层（让它「看得出来」的关键）**：
   `backdrop-filter` 只能折射**有变化**的东西 —— 纯色背景模糊完还是纯色，
   玻璃就退化成一个普通深色栏。所以页面背景必须有一层**极淡的主题色渐变**
   （macOS 壁纸），玻璃背后才有东西可折射。参数见 §4.3。
1. **底色层**：半透明 `rgba` 底 + 1px 高光描边 + `inset` 内阴影 → 表达玻璃的「厚度」。
2. **模糊层**（核心）：`backdrop-filter: blur(20px) saturate(220%)`
   —— 玻璃之所以是玻璃，靠的是模糊 + 饱和度提升，**不是渐变**。
3. **环境光层**：`::before` 用主色染色的径向渐变 + 斜向镜面光泽，
   配合 `isolation: isolate` + `z-index: -1` 压在内容**下面**（不挡文字）。

**主题自适应**：环境光用 `color-mix(in srgb, var(--el-color-primary) …)`，
所以换主题色（默认 / 绿荫草场 / 荣耀典藏）玻璃的染色跟着变，不用为每个主题写一套。

**为什么没用 SVG `feDisplacementMap` 做边缘折射**：
web-craft-pro 本身也没用；`feDisplacementMap` 需要 SVG 滤镜 + `feImage`，
对大面积固定区域开销大，且在部分浏览器上会整块渲染失败（变黑/变透明）。
`backdrop-filter` + 高光描边已经足够表达「有厚度」，性价比更高。

> ⚠️ **踩坑记录（改这几个组件前必看）**：
> 在 `<style scoped>` 里**不能写 `background`**（连 `background: transparent` 都不行）——
> scoped 规则的优先级（0,2,0）高于全局的 `.erp-glass`（0,1,0），
> 一写就会把玻璃底色顶掉，面板变成完全透明，**白字压在浅色背景上直接看不清**。
> 正确做法：把底色完全交给全局的 `.erp-glass` / `.erp-glass--dark`，scoped 里一个字都不写。

### 4.3 极淡主题壁纸（背景渐变的确切参数）

壁纸 = 5 团 `radial-gradient`，全部锚在**视口**（`background-attachment: fixed`），
所以内容滚动时玻璃背后的颜色分布保持稳定。

| 变量 | 取值 | 用途 |
|---|---|---|
| `--erp-wall-primary` | `color-mix(in srgb, var(--el-color-primary) 8%, transparent)` | 主色团（跟随主题色） |
| `--erp-wall-cool` | `rgba(64, 201, 255, 0.05)` | 冷色团（避免整页单色蓝） |
| `--erp-wall-warm` | `rgba(255, 173, 92, 0.05)` | 暖色团 |
| `--erp-wall-deep` | `color-mix(in srgb, var(--el-color-primary) 4%, transparent)` | 压深的一团 |

**落点**（全部在 `glass.scss` 里用 `body` 前缀压过 `layouts/index.vue` 的 scoped 规则）：

| 元素 | 处理 |
|---|---|
| `body` | 底色 `#f6f8f9` + 5 团壁纸（`background-attachment: fixed`）→ 侧边栏背后那一竖条靠它 |
| `.erp-main`（纵向布局的内容列） | 改成 `transparent`，直接透出 body 的壁纸 |
| `.app-main-container`（内容白面板） | **保留不透明白底**，只叠一层更淡的 3 团壁纸 → 数据可读性零风险，但玻璃背后有颜色 |
| `.tag-view-show`（横向布局标签栏外层） | 改成 `transparent`，别挡住玻璃 |

> ⚠️ **alpha 上限 8%**：这是要盯一整天的后台，背景不能抢数据的注意力。
> 玻璃自身的染色（`--erp-glass-tint-*`，13% / 30%）是**材质色**，与页面背景分开算。

### 4.4 降级策略

| 情况 | 行为 |
|---|---|
| 浏览器不支持 `backdrop-filter` | `@supports` 回落到**实心**底色（深色 `#21252b` / 浅色 `rgba(255,255,255,.82)`）—— 绝不留透明 |
| 系统开启「减弱透明度」（`prefers-reduced-transparency: reduce`） | 同样回落到实心，玻璃消失但布局与可读性不变 |
| 系统开启「减弱动态效果」（`prefers-reduced-motion: reduce`） | 玻璃是**静态材质**不是动效，不受影响；它附带的过渡由全局闸门统一关闭 |

### 4.5 对比度

| 玻璃 | 底色 | 文字色 | 对比度 |
|---|---|---|---|
| 深色（顶栏 / 侧边栏） | `rgba(28,32,39,.74)` 压在模糊后的背景上 | `hsla(0,0%,100%,.95)` | ≥ 5:1 ✅ |
| 浅色（标签栏 / 顶栏） | `rgba(255,255,255,.62)` | `rgba(15,23,42,.82)` | ≥ 7:1 ✅ |

环境光层会给玻璃染色，所以强度压得很低（浅色 13% / 深色 30%），
染色后仍留有余量，不会把白字洗成浅蓝。
页面壁纸（§4.3）最浓也只有 8%，且**只落在背景上**，
数据面板仍是**不透明白底**，正文对比度与改动前完全一致。

### 4.6 为什么不铺到表格 / 表单

- **可读性**：表格和表单是长时间注视区，半透明底 + 背景色会拉低文字对比度，
  盯一屏数据就累。
- **性能**：大面积 `backdrop-filter` 在滚动时每帧都要重新采样背景 → GPU 占用很高，
  低端机直接掉帧（表格恰恰是最常滚动的区域）。
- **层叠冲突**：表格有斑马纹和**固定列（`position: sticky`）**，
  玻璃的层叠上下文与包含块会干扰 sticky 定位。
- **定位**：数据要「稳」，界面可以有性格 —— 玻璃给壳，数据给内容。

### 4.7 浮层提示（tooltip）：唯一的「小玻璃」

表格溢出提示（`show-overflow-tooltip`）这类**小浮层**是玻璃可以落地的地方 ——
它面积小、短暂、不承载数据密集内容。

- **视觉**：Element Plus 默认的黑色实心气泡在浅色后台里像一块补丁。
  改成浅色玻璃卡（`frontend/src/styles/tooltip.scss`）：
  半透明白底 + `backdrop-filter: blur(14px)` + 1px 高光描边 + 顶部高光棱
  + 主色环境光 + 柔和投影，10px 圆角。
- **动效**：「镜头合焦」—— 透明度 0→1 叠 `blur(4px)→0`，200ms
  （对应 web-craft-pro 的 Lens Focus，压缩到小浮层尺度）。
- **降级**：不支持 `backdrop-filter` / `prefers-reduced-transparency` → 回落实心白底。

> ★ **动效绝对不能碰 transform**：Element Plus 的 popper 是靠 **inline
> `transform: translate(x, y)`** 定位的（元素本体停在视口角落，靠 transform 移到目标位置）。
> 一旦给 transform 加过渡，气泡就会从视口左下角「飞」/「滑」到目标位置 ——
> 这是本项目踩过两次的坑（飞入、从左到右滑一下）。
> 所以浮层的过渡属性被限定成 `opacity, filter`，**位置变化一律瞬时**。

---

## 5. 反例：后台系统里的噪音

以下都是**真实存在过的营销页/展示页做法**，在本项目里**一律禁止**：

| 反例 | 为什么是噪音 |
|---|---|
| **整页入场动画**（页面加载时整块内容飞入） | ERP 是工具不是作品。用户每天进来十几次，每次都要「等动画演完」才能开始干活 |
| **卡片依次弹跳 / 缩放进场** | 弹跳曲线在专业工具里显得轻浮；且信息密度高的页面里，多个元素先后动会互相干扰 |
| **大幅缩放**（0.6 → 1.0 之类） | 缩放超过 0.98 就会让人眼睛重新对焦 —— 一次聚焦成本远高于动效带来的收益 |
| **无限循环动画**（呼吸光标、跑马灯、旋转装饰） | 后台页面是常驻标签页，循环动画会持续消耗注意力与 GPU，还可能触发晕动症 |
| **滚动视差 / 滚动揭示**（scroll reveal） | ERP 页面通常没有滚动叙事；用户滚到一半发现内容还在等动画才出现，会以为页面卡了 |
| **鼠标跟随的光斑 / 磁吸按钮** | 干扰精确点击，属于「炫技」 |
| **元素飞入 / 飞出的页面转场** | 会打断工作流，且路由转场本来就有淡入 |
| **表格行「逐条滑入」超过 8 行** | 30 行错峰 600ms = 用户盯着空白表格等半秒 |
| **错误提示 shake / 抖动** | 错误是要被**读**的文字，抖动让人读不下去；用红字 + 图标就够 |
| **无限旋转的 loading 装饰** | 除了 `el-loading`，不要自己加装饰性旋转；长时间任务用进度条 |
| **把液态玻璃铺到表格 / 表单 / 卡片内容区** | 数据密集区要的是稳定对比度和长时间可读；大面积 `backdrop-filter` 滚动时极吃 GPU；还会干扰表格固定列的 `position: sticky`。玻璃只做壳（§4.1） |

> 这些里的大部分来自开源项目 [web-craft-pro](https://github.com/GitUser-Ov/web-craft-pro)（MIT）
> —— 它面向的是**苹果官网式的营销页**，追求「电影感」和「一屏一主角」。
> 本项目只借鉴它的**机制**（令牌化、降级闸门、错峰进入、自动化体检思路），
> **不借鉴它的效果**（视差推镜、模糊卷帘、跑马灯、滚动揭示）。
>
> **液态玻璃是个例外** —— 见 §4：壳层用玻璃，数据层不用。

---

## 6. 给 AI 的说明

### 6.1 加动效的默认流程

1. **先判断该不该加。** 只有「用户能感知到的状态变化」才配动效：
   元素出现/消失、数据换了一屏、操作成功/失败、焦点位置改变。
   页面首屏渲染、路由切换、主题切换 —— **不加**。
2. **先找现成的。** Element Plus 自带 transition（弹窗、下拉、message、loading）**优先级最高**。
   能用它的就别自己写。
3. **确实要自己写时，只写 CSS**，类名从 §1.4 的工具类里挑；没有合适的再在组件的
   `<style scoped>` 里写，但**时长/缓动必须引用 `var(--motion-*)`**，不许写字面量。
4. **幅度往小里写。** 位移 4~8px，缩放 0.98，时长 120~250ms。不确定就取最小值。
5. **确认降级。** 新写的动画在 `prefers-reduced-motion: reduce` 下必须消失 ——
   全局兜底已经处理了 CSS 动画；JS 动画要自己用 `useReducedMotion()` 判断。

### 6.2 默认速查

| 场景 | 默认写法 |
|---|---|
| 列表/表格行进入 | `animation: motion-rise-in var(--motion-duration-base) var(--motion-ease-entrance) backwards;` + `nth-child` 递增 20ms（≤ 8 项） |
| 按钮 | 加 `class="motion-pressable"` |
| 弹窗 / 下拉 | **不动**，用 Element Plus 自带的 |
| 加载中 | `v-loading` / `:loading`，**不动** |
| 错误 | `ElMessage` / `el-alert`，**不抖动** |
| 成功 | `ElMessage`（可选 `.motion-flash-success` 一次性光圈） |
| 区块出现 | `.motion-rise-in-lg`（8px + 淡入） |
| 导航外壳（顶栏 / 侧边栏 / 标签栏） | 加 `erp-glass`（浅色）或 `erp-glass--dark`（深色）类，**不要在 scoped 里写 background**（§4.2 踩坑记录） |

★ **填充模式一律写 `backwards`，不要写 `both`** —— `both` 会在动画结束后继续保留
`transform: translateY(0)`，而非 none 的 transform 会生成新的包含块，
**让 `el-table` 固定列的 `position: sticky` 失效**（Element Plus 2.14 用 sticky 实现 fixed 列）。

### 6.3 什么时候**不该**加动效

- 用户没有触发任何操作，屏幕上有东西在动。
- 动效让用户**等**（超过 250ms，或需要等动画结束才能看清内容）。
- 动效让页面**位置漂移**（元素飞进飞出导致下面的内容被顶来顶去 → CLS）。
- 同一个屏幕里有**两个以上**元素在动 —— 「一屏一主角」的克制原则同样适用于后台。
- 动效只是为了「好看」而不是为了「说明刚才发生了什么」。
- 给数据密集区（表格 / 表单）加玻璃材质 —— 玻璃是壳的特权（§4.5）。

### 6.4 提交前自检

- [ ] 新增动画都引用了 `var(--motion-*)`，没有硬编码 `200ms` / `ease`？
- [ ] 没有动画时长超过 250ms？
- [ ] 没有弹跳曲线（`cubic-bezier` 的 y > 1）？
- [ ] 位移 ≤ 8px、缩放 ≥ 0.98？
- [ ] 错峰项数 ≤ 8？
- [ ] `prefers-reduced-motion: reduce` 下动画消失？
- [ ] 动效不会引起布局偏移（CLS）？
- [ ] 动效不会让用户「等」？
- [ ] 玻璃只加在壳层，没有铺到表格 / 表单？
- [ ] 玻璃在不支持 `backdrop-filter` 的浏览器里回落成**实心**（不是透明）？

---

## 7. 相关文件

| 文件 | 作用 |
|---|---|
| `frontend/src/styles/motion.scss` | ★ token 定义 + 工具类 + 降级闸门（已全局引入） |
| `frontend/src/composables/useMotion.ts` | `useReducedMotion()` / `staggerDelay()` |
| `frontend/src/styles/erp.scss` | 引入 `motion.scss` / `glass.scss` 的地方 |
| `frontend/src/styles/glass.scss` | ★ 液态玻璃材质层（令牌 + `.erp-glass` / `.erp-glass--dark` + 降级） |
| `frontend/src/styles/tooltip.scss` | ★ 浮层提示的视觉与动效（浅色玻璃卡 + 合焦淡入 + 「不碰 transform」约束） |
| `frontend/src/layouts/components/Erp{Top,Side,Tabs}/` | 玻璃的落点（顶栏 / 侧边栏 / 标签栏） |
| `frontend/src/components/erp/*.vue` | 公用组件里已落地的动效 |
