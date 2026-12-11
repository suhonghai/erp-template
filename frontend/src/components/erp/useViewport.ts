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
/** 手机适配：手机断点（≤767） */
export const PHONE_MAX = 767;
/** 手机适配：抽屉布局断点（≤1023） */
export const DRAWER_MAX = 1023;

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

  /**
   * ★ 手机适配（mobile-fit）专用断点
   *
   *   项目里原本有两套断点（MOBILE_MAX=640 / TABLET_MAX=1024），
   *   但「手机适配」这套规则用的是 767 / 1023：
   *     手机   ≤ 767   —— 表格变卡片、筛选进底部弹层、弹窗铺满整屏
   *     平板   768–1023 —— 侧栏进抽屉、卡片两列、弹窗居中留白
   *     电脑   ≥ 1024   —— 一像素不动
   *
   *   这三个值和「电脑版不动」的红线对齐，所以单独加，
   *   不动 MOBILE_MAX（现有页面按 640 裁列的逻辑照旧）。
   */
  /** 手机（≤767）—— 卡片 / 底部弹层 / 满屏弹窗 */
  const isPhone = computed(() => width.value <= PHONE_MAX);
  /** 抽屉布局（≤1023）—— 侧边栏收进抽屉 */
  const isDrawer = computed(() => width.value <= DRAWER_MAX);

  return { width, isMobile, isTablet, isCompact, isPhone, isDrawer };
}
