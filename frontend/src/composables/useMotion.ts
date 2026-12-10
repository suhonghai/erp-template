/**
 * ★ 动效相关的组合式函数
 *
 *   动效的样式参数一律来自 `src/styles/motion.scss` 的 CSS 变量，
 *   这里只负责「运行时才知道」的两件事：
 *     1. 系统是否开启了「减弱动态效果」（prefers-reduced-motion）；
 *     2. 列表逐项进入时的错峰延迟怎么算。
 *
 *   ★ 不要在这里写动画时长/缓动的字面量 —— 那些一律走 CSS 变量，
 *     否则规范（docs/motion.md）里的 token 表就失效了。
 */
import { onBeforeUnmount, onMounted, ref, type Ref } from "vue";

/** matchMedia 的兼容取值 */
const getMotionQuery = (): MediaQueryList | null => {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return null;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)");
};

/**
 * 系统是否开启了「减弱动态效果」。
 *
 * ★ 为什么要 JS 侧也判断一遍：
 *   CSS 的 `@media (prefers-reduced-motion: reduce)` 只能关掉 CSS 动画；
 *   而 JS 驱动的动画（requestAnimationFrame、逐项延迟等）必须自己判断。
 *
 * ★ 用法：
 *   const reduced = useReducedMotion();
 *   if (!reduced.value) { startAnimation(); }
 */
export function useReducedMotion(): Ref<boolean> {
  const reduced = ref(false);
  const query = getMotionQuery();

  if (query) {
    reduced.value = query.matches;
    const onChange = (event: MediaQueryListEvent) => {
      reduced.value = event.matches;
    };
    onMounted(() => {
      // 老浏览器只支持 addListener
      if (typeof query.addEventListener === "function") {
        query.addEventListener("change", onChange);
      } else if (typeof query.addListener === "function") {
        query.addListener(onChange);
      }
    });
    onBeforeUnmount(() => {
      if (typeof query.removeEventListener === "function") {
        query.removeEventListener("change", onChange);
      } else if (typeof query.removeListener === "function") {
        query.removeListener(onChange);
      }
    });
  }

  return reduced;
}

/**
 * 列表逐项进入的错峰延迟（毫秒）。
 *
 * ★ 上限很重要：表格可能几十上百行，逐行累加延迟会变成「等半天才看到内容」。
 *   超过 maxItems 之后一律返回 0 —— 后面的行同时出现。
 *
 * @param index  当前项的下标（从 0 开始）
 * @param step   每项间隔（毫秒），默认与 --motion-stagger-step 一致
 * @param maxItems 最多错峰几项，超出就不再累加
 */
export function staggerDelay(index: number, step = 20, maxItems = 8): number {
  if (!Number.isFinite(index) || index < 0) return 0;
  if (index >= maxItems) return 0;
  return Math.round(index * step);
}
