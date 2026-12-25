<!--
  PhysicsDrop 物理掉落
  ────────────────────────────────────────────────────────────
  标签像真东西一样掉下来，互相碰撞堆在底部，还能用鼠标 / 手指抓起来扔。

  按 dachuiai.com/c/physics-drop.md 的 Vue 版改写（项目不是 React）：
    · 物理计算交给 matter-js，画面仍是普通 DOM 元素
    · 每帧把 Matter 的位置 / 角度写到元素的 transform 上
    · 滚到眼前才开始计算（IntersectionObserver）
    · 开了「减弱动态效果」时不去算物理，标签直接整齐摆在底部
    · 双击附近把标签炸开（原组件自带的小彩蛋）
    · ★ 增量更新：新增标签只让新标签从顶部掉落；取消的标签被抛飞出去，
      已在场上的标签保持原位置，不会整块重置跳动。

  用法：
    <physics-drop :tags="tags" class="my-stage" />
    tags: [{ label, bg, fg?, round?, key? }]

  ★ tags 保持引用稳定（用 computed / 常量），每个标签用 key 标识身份。
-->
<template>
  <div
    ref="stage"
    class="pd-stage"
    :class="{ 'is-grab': grabbing, 'is-over': hovering }"
  >
    <ul class="pd-list">
      <li
        v-for="tag in displayTags"
        :key="tag._key"
        :ref="(el) => setItemEl(el, tag._key)"
        class="pd-item"
        :class="{ 'is-round': tag.round, 'is-leaving': tag.leaving }"
        :style="{ background: tag.bg, color: tag.fg ?? '#111' }"
      >
        {{ tag.label }}
      </li>
    </ul>
    <div v-if="!displayTags.length" class="pd-empty">
      <slot name="empty">暂未选择</slot>
    </div>
  </div>
</template>

<script lang="ts">
/** 一个物理标签 */
export interface PhysicsTag {
  /** 显示文字 */
  label: string;
  /** 背景色（可传 CSS 变量，跟随主题） */
  bg: string;
  /** 文字颜色，默认 #111 */
  fg?: string;
  /** 圆形标签（一般用于两字以内的短标签） */
  round?: boolean;
  /** 身份标识：新增 / 删除靠它区分是哪一块标签 */
  key?: string | number;
}

/** 内部渲染项：带稳定 key 与「正在被抛出去」标记 */
interface RenderTag extends PhysicsTag {
  _key: string;
  leaving?: boolean;
}
</script>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { ComponentPublicInstance } from "vue";
import Matter from "matter-js";

defineOptions({
  name: "PhysicsDrop",
});

const { Engine, Bodies, Body, Composite, Constraint, Query } = Matter;

const props = defineProps<{
  tags: PhysicsTag[];
}>();

const stage = ref<HTMLDivElement | null>(null);
const grabbing = ref(false);
const hovering = ref(false);
const displayTags = ref<RenderTag[]>([]);

const tagKey = (tag: PhysicsTag, index = 0) =>
  String(tag.key ?? `${tag.label}-${index}`);

/** 标签 DOM（不放进响应式，避免每帧 transform 触发依赖收集） */
const itemEls = new Map<string, HTMLElement>();

const setItemEl = (
  el: Element | ComponentPublicInstance | null,
  key: string
) => {
  if (el instanceof HTMLElement) itemEls.set(key, el);
  else itemEls.delete(key);
};

interface DropItem {
  key: string;
  el: HTMLElement;
  body: Matter.Body;
  w: number;
  h: number;
}

/** 当前物理世界相关状态（只在非减弱动效模式创建） */
let box: HTMLDivElement | null = null;
let W = 0;
let H = 0;
let engine: Matter.Engine | null = null;
let world: Matter.World | null = null;
let walls: Matter.Body[] = [];
let resizeObserver: ResizeObserver | null = null;
let started = false;
let running = false;
let raf = 0;
let last = 0;
const items = new Map<string, DropItem>();
/** 当前抓在手里的标签（tick 里的越界兜底也要用到，所以放模块级） */
let grab: Matter.Constraint | null = null;
let grabbedItem: DropItem | null = null;
const leaveTimers = new Map<string, number>();
const observers: IntersectionObserver[] = [];
const cleanups: Array<() => void> = [];

const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ------------------------------------------------------------
 * ★ 减弱动态效果：不跑物理，整齐摆在底部
 * ---------------------------------------------------------- */
const layoutReducedMotion = () => {
  if (!box) return;
  const width = box.clientWidth;
  const height = box.clientHeight;
  let x = 12;
  let y = height - 12;
  for (const tag of displayTags.value) {
    const el = itemEls.get(tag._key);
    if (!el) continue;
    if (x + el.offsetWidth > width - 12) {
      x = 12;
      y -= el.offsetHeight + 8;
    }
    el.style.transform = `translate(${x}px, ${y - el.offsetHeight}px)`;
    x += el.offsetWidth + 8;
  }
};

/* ------------------------------------------------------------
 * ★ 物理世界
 * ---------------------------------------------------------- */
/** 松手：从世界里摘掉拖拽弹簧，复位抓取状态（重复调用无害） */
const releaseGrab = () => {
  if (grab && world) Composite.remove(world, grab);
  grab = null;
  grabbedItem = null;
  grabbing.value = false;
  hovering.value = false;
};

const removeBody = (key: string) => {
  const item = items.get(key);
  if (!item) return;
  if (world) Composite.remove(world, item.body);
  items.delete(key);
};

/**
 * 让一个还在场上的标签「弹一下」：
 * 用于标签文案原地变化（例如「+N」汇总标签数量增减）时给视觉反馈。
 */
const bounceBody = (key: string) => {
  const item = items.get(key);
  if (!item || !engine) return;
  const { body } = item;
  Body.setVelocity(body, {
    x: (Math.random() - 0.5) * 6,
    y: -11,
  });
  Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.2);
};

/** 把移除的标签「抛出去」：朝远离舞台中心的方向飞走 */
const ejectBody = (key: string) => {
  const item = items.get(key);
  if (!item || !engine) return;
  if (grabbedItem?.key === key) releaseGrab();
  const { body } = item;
  const dir = body.position.x < W / 2 ? -1 : 1;
  // 不再和别的标签 / 墙碰撞，直接飞出去
  body.collisionFilter.mask = 0;
  body.frictionAir = 0.001;
  // 速度别太夸张：约 0.3~0.4s 飞出舞台，肉眼能看清它被「扔出去」
  Body.setVelocity(body, { x: dir * 8, y: -6 });
  Body.setAngularVelocity(body, dir * 0.16);
};

/** 抛飞动画播完再真正移除 DOM / 物理体 */
const scheduleLeaveRemoval = (key: string) => {
  if (leaveTimers.has(key)) return;
  const timer = window.setTimeout(() => {
    leaveTimers.delete(key);
    displayTags.value = displayTags.value.filter(
      (tag) => !(tag._key === key && tag.leaving)
    );
    removeBody(key);
  }, 650);
  leaveTimers.set(key, timer);
};

/** 给新出现的标签建物理体（已在场上的旧标签完全不动） */
const mountNewBodies = () => {
  if (!engine || !world || !box) return;
  let spawnIndex = 0;
  for (const tag of displayTags.value) {
    if (tag.leaving || items.has(tag._key)) continue;
    const el = itemEls.get(tag._key);
    if (!el) continue;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    if (!w || !h) continue;
    // 横向落点收在舞台内（侧栏只有 200 多像素，按原公式随机可能贴墙）
    const halfW = w / 2;
    const pad = Math.min(halfW + 6, W / 2);
    const x = pad + Math.random() * Math.max(0, W - pad * 2);
    // ★ 都在舞台正上方按顺序错开：从上方掉下来（不是从左往右滑入）
    const y = -50 - spawnIndex * 32;
    const angle = (Math.random() - 0.5) * 0.9;
    const opts = {
      restitution: 0.42,
      friction: 0.28,
      frictionAir: 0.004,
      density: 0.0016,
      angle,
    };
    const body = tag.round
      ? Bodies.circle(x, y, w / 2, opts)
      : Bodies.rectangle(x, y, w, h, {
          ...opts,
          chamfer: { radius: h / 2 - 1 },
        });
    // ★ 一建出来就写到真实的顶部位置 —— 不要先丢到 (-999,-999) 再过渡过来
    el.style.transform =
      `translate(${body.position.x - w / 2}px, ${body.position.y - h / 2}px) ` +
      `rotate(${body.angle}rad)`;
    items.set(tag._key, { key: tag._key, el, body, w, h });
    if (started) Composite.add(world, body);
    spawnIndex++;
  }
  if (!started && spawnIndex > 0) start();
};

const STEP = 1000 / 60;
let accumulator = 0;

const tick = (now: number) => {
  if (!engine) return;
  raf = requestAnimationFrame(tick);
  // ★ 固定步长 + 追帧：低帧率（比如大毛玻璃面板拖慢渲染）时每帧多跑几步，
  //   否则单帧 delta 被截在 16.7ms，动画会比真实时间慢好几倍。
  const elapsed = Math.min(Math.max(now - last, 0) || STEP, 100);
  last = now;
  accumulator += elapsed;
  let steps = 0;
  while (accumulator >= STEP && steps < 6) {
    Engine.update(engine, STEP);
    accumulator -= STEP;
    steps++;
  }
  if (accumulator > STEP) accumulator = STEP;
  if (!steps) return;
  for (const { key, el, body, w, h } of items.values()) {
    // 兜底：正常标签被甩出舞台（极端高速穿墙）时，送回顶部重新掉进来
    // 抛飞中的标签（mask=0，正在被取消）不拦，让它按设计飞出画面
    if (body.collisionFilter.mask !== 0) {
      const margin = 40;
      const invalid =
        !Number.isFinite(body.position.x) ||
        !Number.isFinite(body.position.y) ||
        !Number.isFinite(body.angle);
      const escaped =
        invalid ||
        body.position.x < -w - margin ||
        body.position.x > W + w + margin ||
        body.position.y > H + h + margin ||
        body.position.y < -H - 1200;
      if (escaped) {
        // ★ 一旦数值坏掉（NaN）或穿墙飞出，必须把抓取弹簧也一起摘掉，
        //   否则残留的弹簧会把标签钉在半空中下不来
        if (grabbedItem?.key === key) releaseGrab();
        const pad = Math.min(w / 2 + 6, W / 2);
        const rx = pad + Math.random() * Math.max(0, W - pad * 2);
        Body.setPosition(body, { x: rx, y: -h / 2 - 20 });
        Body.setAngle(body, 0);
        Body.setVelocity(body, { x: 0, y: 0 });
        Body.setAngularVelocity(body, 0);
      }
    }
    if (
      Number.isFinite(body.position.x) &&
      Number.isFinite(body.position.y) &&
      Number.isFinite(body.angle)
    ) {
      el.style.transform =
        `translate(${body.position.x - w / 2}px, ${body.position.y - h / 2}px) ` +
        `rotate(${body.angle}rad)`;
    }
  }
};

const start = () => {
  if (!engine || !world) return;
  if (!started) {
    started = true;
    Composite.add(
      world,
      Array.from(items.values()).map((item) => item.body)
    );
  }
  if (!running) {
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }
};

const stop = () => {
  running = false;
  cancelAnimationFrame(raf);
};

/** 边界墙内缩一点，标签滚到舞台边上时不会被 overflow:hidden 切掉半个角 */
const WALL_MARGIN = 8;
const WALL_OPTIONS = { isStatic: true, friction: 0.5, restitution: 0.25 };

/** 重建边界墙（舞台尺寸变化时调用，否则旧的物理边界会和新的 DOM 高度对不上） */
const rebuildWalls = () => {
  if (!world) return;
  if (walls.length) Composite.remove(world, walls);
  walls = [
    // 底部地板 + 左右侧墙（比舞台大一圈，标签甩出去也能弹回来）
    Bodies.rectangle(
      W / 2,
      H - WALL_MARGIN + 40,
      W + 400,
      80,
      WALL_OPTIONS
    ),
    Bodies.rectangle(
      WALL_MARGIN - 40,
      H / 2 - 400,
      80,
      H + 1400,
      WALL_OPTIONS
    ),
    Bodies.rectangle(
      W - WALL_MARGIN + 40,
      H / 2 - 400,
      80,
      H + 1400,
      WALL_OPTIONS
    ),
  ];
  Composite.add(world, walls);
};

/** 舞台变小后把越界的标签推回可见区域，避免停在新的地板下面 */
const clampBodiesToBounds = () => {
  for (const item of items.values()) {
    if (item.body.collisionFilter.mask === 0) continue;
    const { body, w, h } = item;
    const minX = Math.min(w / 2 + WALL_MARGIN, W / 2);
    const maxX = Math.max(W - w / 2 - WALL_MARGIN, W / 2);
    const maxY = Math.max(H - h / 2 - WALL_MARGIN, H / 2);
    const x = Math.min(Math.max(body.position.x, minX), maxX);
    const y = body.position.y > maxY ? maxY : body.position.y;
    if (x !== body.position.x || y !== body.position.y) {
      Body.setPosition(body, { x, y });
      Body.setVelocity(body, { x: 0, y: 0 });
      Body.setAngularVelocity(body, 0);
    }
  }
};

/** 舞台尺寸变化：重新测量并同步物理边界 */
const handleBoxResize = () => {
  if (!box) return;
  const nw = box.clientWidth;
  const nh = box.clientHeight;
  if (!nw || !nh) return;
  if (reducedMotion()) {
    W = nw;
    H = nh;
    layoutReducedMotion();
    return;
  }
  if (!engine || !world) return;
  if (nw === W && nh === H) return;
  W = nw;
  H = nh;
  rebuildWalls();
  clampBodiesToBounds();
  start();
};

/** 初始化物理世界：只做一次（标签变化走 syncTags，不再重建世界） */
const setupPhysics = () => {
  box = stage.value;
  if (!box) return;
  W = box.clientWidth;
  H = box.clientHeight;
  if (!W || !H) {
    // 抽屉还没完成布局时先不建世界，等容器有真实尺寸再初始化
    resizeObserver?.disconnect();
    resizeObserver = new ResizeObserver(() => {
      if (!box || !box.clientWidth || !box.clientHeight) return;
      resizeObserver?.disconnect();
      resizeObserver = null;
      setupPhysics();
    });
    resizeObserver.observe(box);
    return;
  }

  if (reducedMotion()) {
    layoutReducedMotion();
    resizeObserver?.disconnect();
    resizeObserver = new ResizeObserver(handleBoxResize);
    resizeObserver.observe(box);
    return;
  }

  engine = Engine.create({ gravity: { x: 0, y: 2.5 } });
  world = engine.world;
  rebuildWalls();

  mountNewBodies();

  // 滚到眼前才开始算（抽屉里也是打开后才开始）
  const io = new IntersectionObserver(
    ([entry]) => (entry.isIntersecting ? start() : stop()),
    { threshold: 0.25 }
  );
  io.observe(box);
  observers.push(io);
  // 抽屉里打开即可见：不等 IntersectionObserver 回调，立刻开始掉
  start();

  // 菜单树异步加载、横竖屏切换都会改变舞台高度 → 监听并重建物理边界
  resizeObserver?.disconnect();
  resizeObserver = new ResizeObserver(handleBoxResize);
  resizeObserver.observe(box);

  // ★ 用鼠标 / 手指抓：抓到的位置挂一根弹簧，拉着物体走
  const point = (e: PointerEvent) => {
    const rect = box!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  /**
   * ★ 把拖拽目标点夹在舞台内：
   *   否则鼠标拖到舞台外时弹簧会把标签拉穿边界墙，松手后它就落在
   *   左 / 右 / 下墙外面回不来了（往上拖之所以能回来，是因为上面没有墙）。
   */
  const clampGrabPoint = (p: { x: number; y: number }) => {
    if (!grab || !grabbedItem) return p;
    const offset = grab.pointB as Matter.Vector;
    const m = Math.hypot(grabbedItem.w, grabbedItem.h) / 2;
    const minX = m + offset.x;
    const maxX = W - m + offset.x;
    const minY = m + offset.y;
    const maxY = H - m + offset.y;
    return {
      x: minX > maxX ? W / 2 : Math.min(maxX, Math.max(minX, p.x)),
      y: minY > maxY ? H / 2 : Math.min(maxY, Math.max(minY, p.y)),
    };
  };
  const activeBodies = () =>
    Array.from(items.values())
      .filter((item) => item.body.collisionFilter.mask !== 0)
      .map((item) => item.body);
  const down = (e: PointerEvent) => {
    // 上一根弹簧如果因为丢事件还挂着，先清掉再抓新的
    if (grab) releaseGrab();
    const p = point(e);
    const hit = Query.point(activeBodies(), p)[0];
    if (!hit) return;
    grabbedItem =
      Array.from(items.values()).find((item) => item.body === hit) || null;
    grab = Constraint.create({
      pointA: p,
      bodyB: hit,
      pointB: { x: p.x - hit.position.x, y: p.y - hit.position.y },
      stiffness: 0.12,
      damping: 0.08,
      length: 0,
    });
    Composite.add(world!, grab);
    box!.setPointerCapture(e.pointerId);
    grabbing.value = true;
    // 万一之前被 IntersectionObserver 停掉了，抓取时确保物理在跑
    start();
  };
  const move = (e: PointerEvent) => {
    const p = point(e);
    if (grab) {
      start();
      grab.pointA = clampGrabPoint(p);
    } else {
      hovering.value = Query.point(activeBodies(), p).length > 0;
    }
  };
  const up = () => {
    releaseGrab();
  };

  // 双击，把附近的标签炸开（原组件自带的小彩蛋）
  const blast = (e: MouseEvent) => {
    if (e.detail !== 2) return;
    const rect = box!.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    for (const { body } of items.values()) {
      const dx = body.position.x - x;
      const dy = body.position.y - y;
      const d = Math.hypot(dx, dy) + 1;
      if (d < 260) {
        Body.applyForce(body, body.position, {
          x: (dx / d) * 0.09 * body.mass,
          y: ((dy / d) * 0.09 - 0.05) * body.mass,
        });
      }
    }
  };

  box.addEventListener("pointerdown", down);
  box.addEventListener("pointermove", move);
  box.addEventListener("pointerup", up);
  box.addEventListener("pointercancel", up);
  // ★ 鼠标在窗口外松开时 pointerup 可能丢失，只触发 lostpointercapture；
  //   同时挂 window 的兜底，避免拖拽弹簧残留把标签钉在半空
  box.addEventListener("lostpointercapture", up);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
  window.addEventListener("blur", up);
  box.addEventListener("click", blast);
  cleanups.push(() => {
    box?.removeEventListener("pointerdown", down);
    box?.removeEventListener("pointermove", move);
    box?.removeEventListener("pointerup", up);
    box?.removeEventListener("pointercancel", up);
    box?.removeEventListener("lostpointercapture", up);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
    window.removeEventListener("blur", up);
    box?.removeEventListener("click", blast);
    releaseGrab();
  });
};

/**
 * ★ 标签列表变化时的增量同步：
 *   保留的标签 → 不动
 *   新增的标签 → 挂到顶部掉下来
 *   删除的标签 → 被抛出去，650ms 后从 DOM / 物理世界移除
 */
const syncTags = async () => {
  const incoming = props.tags.map((tag, index) => ({
    ...tag,
    _key: tagKey(tag, index),
  }));

  if (reducedMotion()) {
    displayTags.value = incoming;
    await nextTick();
    layoutReducedMotion();
    return;
  }

  const incomingByKey = new Map(incoming.map((tag) => [tag._key, tag]));
  const next: RenderTag[] = [];
  const kept = new Set<string>();

  // 1) 已有标签：还在的保留在场位置；消失的变成 leaving 被抛出去
  for (const current of displayTags.value) {
    const fresh = incomingByKey.get(current._key);
    if (fresh) {
      // 正在被抛出去又被加回来：清掉旧的，当作新标签重新掉下来
      if (current.leaving) {
        const timer = leaveTimers.get(current._key);
        if (timer) {
          clearTimeout(timer);
          leaveTimers.delete(current._key);
        }
        removeBody(current._key);
        continue;
      }
      const labelChanged = fresh.label !== current.label;
      next.push({ ...fresh, leaving: false });
      kept.add(current._key);
      // ★ 同一标签只是文字变了（如「+N」数量增减）→ 原地弹一下做反馈
      if (labelChanged) bounceBody(current._key);
      continue;
    }
    if (current.leaving) {
      next.push(current);
      continue;
    }
    next.push({ ...current, leaving: true });
    ejectBody(current._key);
    scheduleLeaveRemoval(current._key);
  }

  // 2) 新加的标签（等下一帧 DOM 挂上后再建物理体）
  for (const fresh of incoming) {
    if (kept.has(fresh._key)) continue;
    // 旧列表里若还有同名 leaving 正在移除，先清掉，免得 key 重复
    const leavingSame = next.find(
      (tag) => tag._key === fresh._key && tag.leaving
    );
    if (leavingSame) {
      const timer = leaveTimers.get(fresh._key);
      if (timer) {
        clearTimeout(timer);
        leaveTimers.delete(fresh._key);
      }
      removeBody(fresh._key);
      const index = next.indexOf(leavingSame);
      if (index >= 0) next.splice(index, 1);
    }
    next.push({ ...fresh, leaving: false });
    kept.add(fresh._key);
  }

  displayTags.value = next;
  await nextTick();
  mountNewBodies();
};

onMounted(() => {
  displayTags.value = props.tags.map((tag, index) => ({
    ...tag,
    _key: tagKey(tag, index),
  }));
  nextTick(() => setupPhysics());
});

watch(
  () => props.tags,
  async () => {
    await nextTick();
    await syncTags();
  }
);

onBeforeUnmount(() => {
  stop();
  resizeObserver?.disconnect();
  resizeObserver = null;
  observers.forEach((io) => io.disconnect());
  observers.length = 0;
  walls = [];
  leaveTimers.forEach((timer) => clearTimeout(timer));
  leaveTimers.clear();
  cleanups.forEach((fn) => fn());
  cleanups.length = 0;
  items.clear();
  itemEls.clear();
  if (engine) {
    Engine.clear(engine);
    engine = null;
  }
  world = null;
  box = null;
});
</script>

<style lang="scss" scoped>
/*
 * ★ 舞台尺寸由使用方通过 class 指定（例如 .menu-drawer__drop { height: 400px }）
 *   标签绝对定位、pointer-events: none —— 抓取统一在舞台层做命中检测。
 */
.pd-stage {
  position: relative;
  overflow: hidden;
  touch-action: none;
  user-select: none;
  cursor: default;

  &.is-over {
    cursor: grab;
  }

  &.is-grab {
    cursor: grabbing;
  }
}

.pd-list {
  /* 不占布局，标签全靠 transform 定位 */
  display: contents;
}

.pd-item {
  position: absolute;
  top: 0;
  left: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  /* 尺寸走 CSS 变量：原组件默认值（56px / 20px / 92px），使用方可按容器缩放 */
  height: var(--pd-pill-h, 56px);
  padding: 0 var(--pd-pill-px, 28px);
  border-radius: 999px;
  font-size: var(--pd-pill-font, 20px);
  font-weight: 900;
  line-height: 1;
  white-space: nowrap;
  pointer-events: none;
  will-change: transform;
  /* ★ 项目全局给元素加了 0.3s all 过渡，会把每帧物理位置平滑拖慢 —— 必须关掉 */
  transition: none !important;
  /* 原组件：内高光 + 底部一点阴影，标签看起来有厚度 */
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35),
    inset 0 -2px 0 rgba(0, 0, 0, 0.08);
  transform: translate(-999px, -999px);

  &.is-round {
    width: var(--pd-round-size, 92px);
    height: var(--pd-round-size, 92px);
    padding: 0;
    border-radius: 50%;
    font-size: var(--pd-round-font, 18px);
  }

  /* 被取消的标签：抛出去的同时淡出（只动 opacity，不影响物理 transform） */
  &.is-leaving {
    animation: pd-eject-fade 0.5s ease forwards;
  }
}

@keyframes pd-eject-fade {
  from {
    opacity: 1;
  }

  to {
    opacity: 0;
  }
}

.pd-empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--erp-aurora-ink-soft, var(--el-text-color-secondary));
  font-size: 12px;
  pointer-events: none;
}
</style>
