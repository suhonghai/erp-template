/**
 * ★ 视口断点（手机 / 平板 / PC）
 *
 *   放在 components/erp 下 —— 组件层和页面层都要用（CrudTable 的操作列固定方式、
 *   页面里的表格列裁剪），放一处避免两套断点打架。
 *
 *   断点取值：
 *   - 手机  ≤ 640px
 *   - 平板  641 ~ 1024px
 *   - PC    > 1024px
 *
 *   ★ 断点不是随便拍的：布局层（layouts/index.vue）在 < 992px 时会切成
 *     「无侧边栏的纵向布局」，所以 992 ~ 1024 这一段仍是有侧边栏的，
 *     但表格可用宽度已经很小 —— 统一按「紧凑」处理更安全。
 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue";

/** 手机断点 */
export const MOBILE_MAX = 640;
/** 平板断点（含） */
export const TABLET_MAX = 1024;

export function useViewport() {
  const width = ref(
    typeof window === "undefined" ? TABLET_MAX + 1 : window.innerWidth
  );

  const update = () => {
    width.value = window.innerWidth;
  };

  onMounted(() => {
    update();
    window.addEventListener("resize", update, { passive: true });
    window.addEventListener("orientationchange", update, { passive: true });
  });

  onBeforeUnmount(() => {
    window.removeEventListener("resize", update);
    window.removeEventListener("orientationchange", update);
  });

  /** 手机 */
  const isMobile = computed(() => width.value <= MOBILE_MAX);
  /** 平板（不含手机） */
  const isTablet = computed(
    () => width.value > MOBILE_MAX && width.value <= TABLET_MAX
  );
  /** 手机 + 平板 —— 需要「紧凑版」布局的地方统一用它 */
  const isCompact = computed(() => width.value <= TABLET_MAX);

  return { width, isMobile, isTablet, isCompact };
}
