<template>
  <!--
    ★ 自绘玻璃浮层（不依赖 Element Plus 的 el-popper / el-dropdown）
      —— 在 EP 的内部结构上改样式连踩四层坑：
         容器类名冲突 / scoped 编译器规则提升 / el-scrollbar 溢出 / inline style 变量。
      这里彻底自己写：结构、定位、动画、材质全部自己控制。

      ★ 动画不用 Vue 的 <Transition>：
        全局样式里有 `all .3s` 的兜底过渡（$base-transition），
        Vue 的 Transition 靠「根元素上发生 transitionend」来判定动画结束，
        一旦根元素（= 定位层）没有真实过渡，元素就会永远卡在 leave 状态不卸载。
        所以自己管 .is-open 类 + 定时器卸载，行为完全确定。
  -->
  <span
    ref="triggerRef"
    class="gp-anchor"
    @click="onTriggerClick"
    @mouseenter="onTriggerEnter"
    @mouseleave="onTriggerLeave"
  >
    <slot name="trigger" />
  </span>

  <Teleport to="body">
    <div
      v-if="mounted"
      ref="popoverRef"
      class="gp-popover"
      :style="wrapperStyle"
      @mouseenter="onPanelEnter"
      @mouseleave="onPanelLeave"
    >
      <div class="gp-panel" :class="{ 'is-open': opened }" :style="panelStyle">
        <slot />
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, computed, nextTick, onBeforeUnmount } from "vue";

/**
 * GlassPopover —— 公共玻璃浮层
 *
 * Props:
 *   placement  top | bottom | left | right（可带后缀 -start/-center/-end，如 "bottom-end"）
 *   align      start | center | end（不给则按 placement 取合理默认值）
 *   width      数字或字符串（数字按 px 处理）
 *   offset     与触发器的间距，默认 8
 *   disabled   禁用时不响应任何交互
 *   trigger    click（默认）| hover
 *   maxHeight  浮层最大高度（数字按 px），默认取视口高度 - 32px
 *
 * Events: open / close
 * Expose: open() / close() / toggle()
 */
const props = defineProps({
  placement: { type: String, default: "bottom" },
  align: { type: String, default: "" },
  width: { type: [Number, String], default: "" },
  offset: { type: Number, default: 8 },
  disabled: { type: Boolean, default: false },
  trigger: { type: String, default: "click" },
  maxHeight: { type: [Number, String], default: "" },
  /**
   * 鼠标移出触发器/面板后，如果页面上存在匹配该选择器的可见弹层
   * （典型：Element Plus 下拉 / 日期选择器被 Teleport 到 body），暂不关闭。
   */
  hoverGuardSelector: { type: String, default: "" },
  /**
   * 点击这些选择器匹配的元素不算「点击外部」。
   * 用于弹层内部包含被 Teleport 出去的 Element Plus 选择器/日期面板。
   */
  ignoreOutsideSelector: { type: String, default: "" },
});

const emit = defineEmits(["open", "close"]);

const triggerRef = ref(null);
const popoverRef = ref(null);
/** 是否已经把浮层挂到 DOM 上 */
const mounted = ref(false);
/** 是否已经展开（控制进出场动画） */
const opened = ref(false);
/** 定位结果 —— 一次性写入 style，绝不加 transition（否则浮层会从视口边缘「飞」过来） */
const position = ref({ top: "0px", left: "0px" });
/** 是否已经算好位置（算好之前整体 visibility:hidden，避免「先在 0,0 闪一下」） */
const ready = ref(false);

let hoverTimer = null;
let closeTimer = null;
/** 打开操作序号：关闭/重新打开时递增，用来取消还在等动画的旧 open() 调用 */
let openSeq = 0;
/** 是否正在执行关闭（含 190ms 退场动画） */
let closing = false;

/* ---------------- placement / align ---------------- */
const parsedPlacement = computed(() => {
  const raw = String(props.placement || "bottom").toLowerCase();
  const parts = raw.split("-");
  const base = ["top", "bottom", "left", "right"].includes(parts[0])
    ? parts[0]
    : "bottom";
  return { base, suffix: parts[1] || "" };
});

const resolvedAlign = computed(() => {
  if (["start", "center", "end"].includes(props.align)) return props.align;
  const suffix = parsedPlacement.value.suffix;
  if (["start", "center", "end"].includes(suffix)) return suffix;
  const base = parsedPlacement.value.base;
  return base === "left" || base === "right" ? "center" : "start";
});

/* ---------------- 样式 ---------------- */
const wrapperStyle = computed(() => ({
  top: position.value.top,
  left: position.value.left,
  // 外层只负责定位：不写 transform / transition
  visibility: ready.value ? "visible" : "hidden",
}));

const panelStyle = computed(() => {
  const style = {};
  if (props.width !== "" && props.width !== null && props.width !== undefined) {
    style.width =
      typeof props.width === "number" ? `${props.width}px` : String(props.width);
  }
  if (
    props.maxHeight !== "" &&
    props.maxHeight !== null &&
    props.maxHeight !== undefined
  ) {
    style.maxHeight =
      typeof props.maxHeight === "number"
        ? `${props.maxHeight}px`
        : String(props.maxHeight);
  }
  return style;
});

/* ---------------- 定位 ---------------- */
const updatePosition = () => {
  const trigger = triggerRef.value;
  const pop = popoverRef.value;
  if (!trigger || !pop) return;

  const t = trigger.getBoundingClientRect();
  // 用 offsetWidth/offsetHeight 而不是 getBoundingClientRect：
  // 进场动画里面板有 transform/scale，rect 会被缩放，量出来的尺寸偏小。
  const pw = pop.offsetWidth;
  const ph = pop.offsetHeight;

  const gap = Number(props.offset) || 0;
  const margin = 8;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const base = parsedPlacement.value.base;
  const al = resolvedAlign.value;

  let top = 0;
  let left = 0;

  if (base === "bottom" || base === "top") {
    top = base === "bottom" ? t.bottom + gap : t.top - ph - gap;
    if (al === "start") left = t.left;
    else if (al === "end") left = t.right - pw;
    else left = t.left + (t.width - pw) / 2;
  } else {
    left = base === "right" ? t.right + gap : t.left - pw - gap;
    if (al === "start") top = t.top;
    else if (al === "end") top = t.bottom - ph;
    else top = t.top + (t.height - ph) / 2;
  }

  // 放不下就翻到另一边
  if (base === "bottom" && top + ph > vh - margin && t.top - ph - gap > margin) {
    top = t.top - ph - gap;
  }
  if (base === "top" && top < margin && t.bottom + ph + gap < vh - margin) {
    top = t.bottom + ph + gap;
  }

  // 视口内兜底
  if (left + pw > vw - margin) left = Math.max(margin, vw - margin - pw);
  if (left < margin) left = margin;
  if (top + ph > vh - margin) top = Math.max(margin, vh - margin - ph);
  if (top < margin) top = margin;

  position.value = {
    top: `${Math.round(top)}px`,
    left: `${Math.round(left)}px`,
  };
};

/* ---------------- 开关 ---------------- */
const nextFrame = () =>
  new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve))
  );

const open = async () => {
  if (props.disabled || opened.value) return;
  const seq = ++openSeq;
  closing = false;
  clearTimeout(closeTimer);
  mounted.value = true;
  opened.value = false;
  ready.value = false;
  await nextTick();
  // 等待期间被关闭/重新打开了 → 这次调用作废，别再往下改状态
  if (seq !== openSeq) return;
  // 先把浮层放到正确位置（此刻还是透明的，用户看不到跳动）
  updatePosition();
  ready.value = true;
  // 等浏览器把「未展开」这一帧画出来，再展开 → 才有进出场过渡
  await nextFrame();
  if (seq !== openSeq) return;
  opened.value = true;
  bindListeners();
  emit("open");
};

const close = () => {
  // ★ 不能只看 opened：展开动画还没跑完（opened 仍为 false）时被关闭
  //   （比如刚点开就点了选项 / 点到了外面）也必须真正关掉 ——
  //   否则动画跑完后浮层反而自己弹出来，而且已经处于打开态关不掉。
  if (!mounted.value || closing) return;
  openSeq++;
  closing = true;
  opened.value = false;
  clearHoverTimer();
  unbindListeners();
  emit("close");
  clearTimeout(closeTimer);
  // 还没定位到可见状态（展开动画没开始）：没有退场动画，直接摘掉节点
  if (!ready.value) {
    mounted.value = false;
    closing = false;
    return;
  }
  // 等退场动画跑完再把节点摘掉
  // ★ ready 保持 true —— 提前置 false 会让外层 visibility:hidden，
  //   退场动画就看不见了。
  closeTimer = setTimeout(() => {
    mounted.value = false;
    closing = false;
  }, 190);
};

const toggle = () => {
  if (opened.value) close();
  else open();
};

const onTriggerClick = () => {
  if (props.disabled || props.trigger !== "click") return;
  toggle();
};

const clearHoverTimer = () => {
  if (hoverTimer) {
    clearTimeout(hoverTimer);
    hoverTimer = null;
  }
};

const onTriggerEnter = () => {
  if (props.disabled || props.trigger !== "hover") return;
  clearHoverTimer();
  open();
};

const hasVisibleMatch = (selector) => {
  if (!selector) return false;
  try {
    return Array.from(document.querySelectorAll(selector)).some((el) => {
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") return false;
      return el.getClientRects().length > 0;
    });
  } catch {
    return false;
  }
};

const closeAfterLeave = () => {
  clearHoverTimer();
  hoverTimer = setTimeout(() => {
    // 弹层里打开了 Element Plus 下拉/日期面板时，鼠标移过去不算离开
    if (hasVisibleMatch(props.hoverGuardSelector)) {
      closeAfterLeave();
      return;
    }
    close();
  }, 180);
};

const onTriggerLeave = () => {
  if (props.disabled || props.trigger !== "hover") return;
  closeAfterLeave();
};

const onPanelEnter = () => {
  if (props.trigger !== "hover") return;
  clearHoverTimer();
};

const onPanelLeave = () => {
  if (props.disabled || props.trigger !== "hover") return;
  closeAfterLeave();
};

/* ---------------- 全局事件 ---------------- */
const onPointerDown = (event) => {
  if (!opened.value) return;
  const target = event.target;
  if (popoverRef.value && popoverRef.value.contains(target)) return;
  if (triggerRef.value && triggerRef.value.contains(target)) return;
  // 被 Teleport 到 body 的子弹层（下拉选项 / 日期面板）也视为弹层内部
  if (
    props.ignoreOutsideSelector &&
    target instanceof Element &&
    target.closest(props.ignoreOutsideSelector)
  ) {
    return;
  }
  close();
};

const onKeydown = (event) => {
  if (event.key === "Escape" || event.key === "Esc") close();
};

const onViewportChange = () => {
  if (opened.value) updatePosition();
};

const bindListeners = () => {
  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("mousedown", onPointerDown, true);
  window.addEventListener("keydown", onKeydown);
  window.addEventListener("resize", onViewportChange);
  window.addEventListener("scroll", onViewportChange, true);
};

const unbindListeners = () => {
  document.removeEventListener("pointerdown", onPointerDown, true);
  document.removeEventListener("mousedown", onPointerDown, true);
  window.removeEventListener("keydown", onKeydown);
  window.removeEventListener("resize", onViewportChange);
  window.removeEventListener("scroll", onViewportChange, true);
};

onBeforeUnmount(() => {
  clearHoverTimer();
  clearTimeout(closeTimer);
  unbindListeners();
});

defineExpose({ open, close, toggle });
</script>

<style lang="scss" scoped>
/* 触发器锚点：只是个包裹，不改变触发器自身的盒子 */
.gp-anchor {
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
}

/*
 * 外层：只负责定位。
 * ★ 这里绝对不能有 transition —— 一旦 left/top 有了过渡，
 *   浮层就会从视口边缘「飞」到目标位置。
 *   （全局样式里有 `all .3s` 的兜底过渡，这里用 !important 明确按死。）
 */
.gp-popover {
  position: fixed;
  z-index: 3000;
  box-sizing: border-box;
  transition: none !important;
}

/* 内层：真正的玻璃面板 + 动画载体 */
.gp-panel {
  box-sizing: border-box;
  color: #232a3d;
  border: 1px solid var(--erp-glass-card-border);
  border-radius: var(--erp-glass-card-radius);
  /* ★ 浮层比页面卡片更实一档。
   *   页面卡片是 0.58 白（压在浅色渐变底板上）；
   *   而浮层是浮在**任意内容**之上 —— 可能压到深色图表/视频卡片，
   *   0.58 会把底色透成灰暗、文字跟着发虚（用户截图里就是这么糊的）。
   *   提到 0.82，玻璃感靠 blur + 1px 高光边 + 多层柔影保留。 */
  background-color: var(--erp-popover-bg, rgba(255, 255, 255, 0.82));
  box-shadow:
    var(--erp-glass-card-shadow),
    inset 0 1px 0 var(--erp-glass-card-edge),
    inset 0 -1px 0 rgba(38, 51, 84, 0.04);
  -webkit-backdrop-filter: blur(var(--erp-glass-card-blur)) saturate(180%);
  backdrop-filter: blur(var(--erp-glass-card-blur)) saturate(180%);

  /* 内容超出视口时纵向可滚；横向永远不滚（否则会冒出一条横向滚动条） */
  max-height: calc(100vh - 32px);
  overflow-x: hidden;
  overflow-y: auto;

  /* 细滚动条，别让系统默认的粗滚动条破坏玻璃质感 */
  scrollbar-width: thin;
  scrollbar-color: rgba(38, 51, 84, 0.2) transparent;

  &::-webkit-scrollbar {
    width: 6px;
    height: 6px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background-color: rgba(38, 51, 84, 0.2);
    border-radius: 3px;
  }

  /* 进出场动画只作用在面板上（外层定位永远是瞬时的） */
  opacity: 0;
  transform: translateY(-6px) scale(0.985);
  transition:
    opacity 0.18s cubic-bezier(0.22, 0.61, 0.36, 1),
    transform 0.18s cubic-bezier(0.22, 0.61, 0.36, 1);

  &.is-open {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

/* 尊重系统的「减弱动态效果」设置 */
@media (prefers-reduced-motion: reduce) {
  .gp-panel {
    transform: none;
    transition: none;

    &.is-open {
      transform: none;
    }
  }
}
</style>
