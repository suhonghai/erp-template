<template>
  <canvas
    ref="canvasRef"
    role="img"
    :aria-label="shapes[current].name"
    class="particle-morph"
    :style="{ background }"
  />
</template>

<script setup>
/*
 * ParticleMorph 粒子聚合（Vue 3 改写版）
 * ---------------------------------------------------------------
 * 源自 dachuiai.com/c/particle-morph.md，按文档要求改写为 Vue 3，
 * 时长、曲线、力度等参数与原文保持一致：
 *   count 7000（手机 2500）/ interval 3800ms / background #05060F
 *   回弹 0.022 / 阻尼 0.86 / 鼠标半径 90px / 拖尾淡出 0.3 / 10 段配色分桶
 *
 * 纯 Canvas，不用 WebGL。滚出屏幕暂停，尊重 prefers-reduced-motion。
 * 手机上点数减半且不接收鼠标推力，只自动轮播。
 */
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'

const props = defineProps({
  shapes: { type: Array, required: true },
  count: { type: Number, default: 7000 },
  interval: { type: Number, default: 3800 },
  background: { type: String, default: '#05060F' },
  index: { type: Number, default: undefined },
})
const emit = defineEmits(['change'])

const canvasRef = ref(null)
const auto = ref(0)
const current = computed(() => props.index ?? auto.value)

const BUCKETS = 10

/* 把图形画到隐藏画布上，读取被涂到的像素当作粒子目的地 */
function samplePoints(shape, w, h, count) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d', { willReadFrequently: true })
  g.fillStyle = '#fff'
  if (shape.path) {
    const size = Math.min(w, h) * 0.8
    g.translate((w - size) / 2, (h - size) / 2)
    g.scale(size / 24, size / 24)
    g.fill(new Path2D(shape.path), 'evenodd')
  } else {
    const len = Math.max(1, (shape.text || '').length)
    const fontSize = Math.min(h * 0.72, (w * 1.5) / len)
    g.font = `900 ${fontSize}px "PingFang SC", "Helvetica Neue", Arial, sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(shape.text || '', w / 2, h / 2)
  }
  const { data } = g.getImageData(0, 0, w, h)
  const hits = []
  for (let y = 0; y < h; y += 2)
    for (let x = 0; x < w; x += 2)
      if (data[(y * w + x) * 4 + 3] > 128) hits.push(x, y)

  const out = new Float32Array(count * 2)
  const n = hits.length / 2
  for (let i = 0; i < count; i++) {
    const k = ((Math.random() * n) | 0) * 2
    out[i * 2] = hits[k] + Math.random() * 2
    out[i * 2 + 1] = hits[k + 1] + Math.random() * 2
  }
  return out
}

const hexRgb = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))
function palette([a, b, c]) {
  const [A, B, C] = [a, b, c].map(hexRgb)
  return Array.from({ length: BUCKETS }, (_, i) => {
    const t = i / (BUCKETS - 1)
    const u = t < 0.5 ? t * 2 : (t - 0.5) * 2
    const [P, Q] = t < 0.5 ? [A, B] : [B, C]
    return `rgb(${P.map((v, k) => Math.round(v + (Q[k] - v) * u)).join(',')})`
  })
}

let cleanup = null

function init() {
  cleanup?.()
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  // 文档：手机上点数从 7000 降到 2500 左右，且不推点
  const touchDevice = !matchMedia('(hover: hover) and (pointer: fine)').matches
  const count = touchDevice ? Math.min(props.count, 2500) : props.count

  const px = new Float32Array(count)
  const py = new Float32Array(count)
  const vx = new Float32Array(count)
  const vy = new Float32Array(count)
  const size = Float32Array.from({ length: count }, () => 0.8 + Math.random() * 1.1)

  let targets = new Float32Array(count * 2)
  let hold = new Float32Array(count)
  let colors = palette(props.shapes[0].colors)
  let W = 0
  let H = 0
  let shown = current.value
  let raf = 0
  let running = false
  let born = false
  const mouse = { x: -9999, y: -9999 }

  const setTargets = (i, burst) => {
    targets = samplePoints(props.shapes[i], W, H, count)
    colors = palette(props.shapes[i].colors)
    if (!burst) return
    for (let k = 0; k < count; k++) {
      // 先炸开再聚拢：往外推一把，再错开时间开始回收
      const a = Math.random() * Math.PI * 2
      const s = 3 + Math.random() * 11
      vx[k] += Math.cos(a) * s
      vy[k] += Math.sin(a) * s
      hold[k] = Math.random() * 26
    }
  }

  const draw = (fade) => {
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = fade
    ctx.fillStyle = props.background
    ctx.fillRect(0, 0, W, H)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = 0.8
    // 按高度分桶上色：每种颜色只切换一次 fillStyle，几千个点也不卡
    for (let b = 0; b < BUCKETS; b++) {
      ctx.fillStyle = colors[b]
      const lo = (H * b) / BUCKETS
      const hi = (H * (b + 1)) / BUCKETS
      for (let i = 0; i < count; i++) {
        const y = targets[i * 2 + 1]
        if ((y >= lo && y < hi) || (b === 0 && y < 0))
          ctx.fillRect(px[i], py[i], size[i], size[i])
      }
    }
  }

  const tick = () => {
    raf = requestAnimationFrame(tick)
    for (let i = 0; i < count; i++) {
      if (hold[i] > 0) hold[i]--
      else {
        vx[i] += (targets[i * 2] - px[i]) * 0.022
        vy[i] += (targets[i * 2 + 1] - py[i]) * 0.022
      }
      const dx = px[i] - mouse.x
      const dy = py[i] - mouse.y
      const d2 = dx * dx + dy * dy
      if (d2 < 8100) {
        const f = ((1 - d2 / 8100) * 2.4) / (Math.sqrt(d2) + 1)
        vx[i] += dx * f
        vy[i] += dy * f
      }
      vx[i] *= 0.86
      vy[i] *= 0.86
      px[i] += vx[i]
      py[i] += vy[i]
    }
    draw(0.3)
  }

  const start = () => {
    if (!running && !reduce) {
      running = true
      raf = requestAnimationFrame(tick)
    }
  }
  const stop = () => {
    running = false
    cancelAnimationFrame(raf)
  }

  const snapToTargets = () => {
    for (let i = 0; i < count; i++) {
      px[i] = targets[i * 2]
      py[i] = targets[i * 2 + 1]
    }
    draw(1)
  }

  const resize = () => {
    const r = canvas.getBoundingClientRect()
    const dpr = Math.min(devicePixelRatio, 2)
    W = Math.round(r.width)
    H = Math.round(r.height)
    if (!W || !H) return
    canvas.width = W * dpr
    canvas.height = H * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    setTargets(shown, false)
    if (!born) {
      born = true
      // 第一帧就有内容：粒子撒满画面，再聚起来
      for (let i = 0; i < count; i++) {
        px[i] = Math.random() * W
        py[i] = Math.random() * H
        hold[i] = Math.random() * 30
      }
    }
    if (reduce) snapToTargets()
  }

  const morphTo = (i) => {
    shown = i
    if (!W) return
    setTargets(i, !reduce)
    if (reduce) snapToTargets()
  }
  morphApi = { morph: morphTo }
  // 外部传入 index 时立即同步一次
  morphTo(current.value)

  const ro = new ResizeObserver(resize)
  ro.observe(canvas)
  const io = new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()))
  io.observe(canvas)

  const move = (e) => {
    if (touchDevice) return
    const r = canvas.getBoundingClientRect()
    mouse.x = e.clientX - r.left
    mouse.y = e.clientY - r.top
  }
  const leave = () => { mouse.x = mouse.y = -9999 }
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerleave', leave)
  resize()
  // 挂载后立即启动，IntersectionObserver 随后只负责滚出暂停/滚回恢复。
  // 若等 IO 首次回调才启动，首屏会先停一帧在散点状态。
  start()

  cleanup = () => {
    stop()
    ro.disconnect()
    io.disconnect()
    canvas.removeEventListener('pointermove', move)
    canvas.removeEventListener('pointerleave', leave)
    if (morphApi?.morph === morphTo) morphApi = null
  }
}

let morphApi = null

onMounted(() => {
  init()
  watch(
    () => props.shapes,
    () => init(),
  )
  watch(
    () => props.index,
    (i) => { if (i !== undefined) morphApi?.morph(i) },
  )
})

onBeforeUnmount(() => cleanup?.())

// 自动轮播：与文档一致，interval=0 或减弱动态时不轮播
let timer = null
watch(
  [current, () => props.interval, () => props.shapes.length],
  ([cur, interval, len]) => {
    clearTimeout(timer)
    if (!interval || reduceMotion()) return
    timer = setTimeout(() => {
      const next = (cur + 1) % len
      auto.value = next
      emit('change', next)
    }, interval)
  },
  { immediate: true },
)
function reduceMotion() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<style lang="scss" scoped>
.particle-morph {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
