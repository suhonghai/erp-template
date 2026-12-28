<template>
  <div class="erp-home">
    <!-- ============ 欢迎横幅 + 粒子聚合（首屏主角） ============ -->
    <section class="erp-hero">
      <div class="erp-hero__copy">
        <p class="erp-hero__eyebrow">ERP 管理后台</p>
        <h1 class="erp-hero__title">{{ greeting }}，{{ displayName }}</h1>
        <p class="erp-hero__sub">
          左侧菜单进入各业务模块，顶部标签栏支持并行处理多个任务；快捷入口可直达最常用的系统管理页面。
        </p>
        <div class="erp-hero__meta">
          <span v-if="roleText" class="erp-hero__chip">当前角色：{{ roleText }}</span>
          <span class="erp-hero__chip">{{ today }}</span>
          <span class="erp-hero__chip">{{ clock }}</span>
        </div>
      </div>

      <!-- 深色粒子屏幕：几千个点聚成图形 → 停顿 → 炸开 → 下一个；鼠标划过把点推开 -->
      <div class="erp-hero__stage">
        <ParticleMorph
          :shapes="morphShapes"
          :index="morphIndex"
          @change="morphIndex = $event"
        />
        <div class="erp-hero__dots" role="tablist" aria-label="粒子图形">
          <button
            v-for="(shape, i) in morphShapes"
            :key="shape.name"
            type="button"
            role="tab"
            :aria-selected="i === morphIndex"
            :aria-label="shape.name"
            :class="{ 'is-active': i === morphIndex }"
            @click="morphIndex = i"
          />
        </div>
      </div>
    </section>

    <!-- ============ 快捷入口 ============ -->
    <el-card v-if="visibleShortcuts.length" shadow="never" class="section-card erp-glass-card">
      <template #header>
        <span class="section-title">快捷入口</span>
      </template>
      <el-row :gutter="16">
        <el-col
          v-for="item in visibleShortcuts"
          :key="item.path"
          :xs="12"
          :sm="8"
          :md="8"
          :lg="8"
        >
          <div class="shortcut" @click="go(item)">
            <span class="shortcut-icon">
              <el-icon><component :is="item.icon" /></el-icon>
            </span>
            <div class="shortcut-name">{{ item.name }}</div>
            <div class="shortcut-desc">{{ item.desc }}</div>
          </div>
        </el-col>
      </el-row>
    </el-card>

    <!-- ============ 系统信息 + 开发提示 ============ -->
    <el-row :gutter="16">
      <el-col :xs="24" :md="13">
        <el-card shadow="never" class="section-card erp-glass-card">
          <template #header>
            <span class="section-title">系统信息</span>
          </template>
          <el-descriptions :column="1" border>
            <el-descriptions-item label="前端框架">
              Vue {{ versions.vue }} · Vite {{ versions.vite }} · Element Plus {{
                versions.elementPlus
              }}
            </el-descriptions-item>
            <el-descriptions-item label="状态管理">
              Pinia {{ versions.pinia }}
            </el-descriptions-item>
            <el-descriptions-item label="后端服务">
              <el-tag :type="healthState.type" size="small" disable-transitions>
                {{ healthState.text }}
              </el-tag>
              <span v-if="healthState.detail" class="health-detail">
                {{ healthState.detail }}
              </span>
            </el-descriptions-item>
            <el-descriptions-item label="服务器时间">
              {{ now }}
            </el-descriptions-item>
          </el-descriptions>
        </el-card>
      </el-col>

      <el-col :xs="24" :md="11">
        <el-card shadow="never" class="section-card erp-glass-card">
          <template #header>
            <span class="section-title">开发提示</span>
          </template>
          <ul class="tips">
            <li>
              系统底座已内置：登录鉴权、角色权限、菜单管理、审计日志、附件存储、
              限流幂等、多租户、Docker 部署与 HTTPS 证书。
            </li>
            <li>
              业务模块（客户/商品/订单/出入库/应收应付…）默认为空，需要时告诉 AI
              「我要开发一个 XX 模块」，它会在现有前后端架构上接着写，不会重搭底座。
            </li>
            <li>
              加模块前请先读 <code>docs/extend.md</code> —— 里面写了模块组成、命名约定、
              数据库迁移写法与常见坑。
            </li>
          </ul>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import ParticleMorph from '@/components/ParticleMorph.vue'
import { ElMessage } from 'element-plus'
import {
  Key,
  List,
  User,
} from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'
import pkg from '../../../package.json'

/*
 * ★ 组件名 = keep-alive 缓存名单的依据。
 *   必须与 src/utils/keepAlive.ts 的 COMPONENT_NAMES 保持一致
 *   （一致性由 src/utils/keepAlive.test.ts 守住）。
 */
defineOptions({
  name: "HomeIndex",
})

const router = useRouter()
const userStore = useUserStore()

/* ---------------------------------------------------------- 粒子聚合图形
 * 文档要求：shapes 必须是稳定的常量，不能每次渲染都新建数组，
 * 否则组件会以为内容变了从头重来。文字用 text，图标用 24×24 的 SVG path。
 */
const morphShapes = [
  { name: 'ERP', text: 'ERP', colors: ['#38E8FF', '#5B6CFF', '#FF3FC8'] },
  {
    name: '立方体',
    path: 'M12 2.4L21.6 7.2v9.6L12 21.6 2.4 16.8V7.2L12 2.4Zm0 4.8L6.5 9.6l5.5 3 5.5-3L12 7.2Zm-6.3 5.3v3.1l5.3 2.9v-3.1l-5.3-2.9Zm7.6 0v3.1l5.3-2.9V12.5l-5.3 2.9Z',
    colors: ['#FFC24D', '#FF5A36', '#A62BFF'],
  },
  {
    name: '闪电',
    path: 'M13.5 1.5 3.8 13.6h6.5l-1.8 8.9 9.7-12.1h-6.5l1.8-8.9Z',
    colors: ['#FFE34D', '#FFAE1F', '#FF4F1F'],
  },
  { name: '数据', text: 'DATA', colors: ['#6DFFC0', '#14DFA0', '#0F8BFF'] },
]
const morphIndex = ref(0)

/* ---------------------------------------------------------------- 用户信息 */
const displayName = computed(
  () => userStore.userInfo?.displayName || userStore.username || '管理员'
)

const roleText = computed(() => {
  const roles = userStore.userInfo?.platformRoles || []
  return roles.length ? roles.join(' / ') : ''
})

/* ---------------------------------------------------------------- 版本信息 */
const versions = {
  vue: pkg.dependencies?.vue ?? '-',
  vite: pkg.devDependencies?.vite ?? '-',
  elementPlus: pkg.dependencies?.['element-plus'] ?? '-',
  pinia: pkg.dependencies?.pinia ?? '-',
}

/* ---------------------------------------------------------------- 时间 */
const now = ref('')
const today = ref('')
const clock = ref('')
let timer: ReturnType<typeof setInterval> | undefined

function formatTime(withDate: boolean) {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  if (!withDate) return time
  const week = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()]
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} 星期${week}`
}

const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 6) return '凌晨好'
  if (h < 9) return '早上好'
  if (h < 12) return '上午好'
  if (h < 14) return '中午好'
  if (h < 18) return '下午好'
  return '晚上好'
})

/* ---------------------------------------------------------------- 后端健康 */
const healthState = ref<{
  type: 'success' | 'danger' | 'info'
  text: string
  detail?: string
}>({ type: 'info', text: '检测中…' })

async function checkHealth() {
  try {
    const res = await fetch('/api/v1/health', { credentials: 'same-origin' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    healthState.value = { type: 'success', text: '正常', detail: 'Spring Boot 服务已响应' }
  } catch (e) {
    healthState.value = {
      type: 'danger',
      text: '不可达',
      detail: e instanceof Error ? e.message : '未知错误',
    }
  } finally {
    // 检测结束
  }
}

/* ---------------------------------------------------------------- 快捷入口 */
const shortcuts = [
  { name: '用户管理', desc: '账号与角色', path: '/system/user', icon: User, permission: 'system:user:list' },
  { name: '角色权限', desc: '角色与菜单分配', path: '/system/role', icon: Key, permission: 'system:role:list' },
  { name: '菜单管理', desc: '侧边栏菜单配置', path: '/system/menu', icon: List, permission: 'system:menu:list' },
]

// ★ 快捷入口必须跟侧边栏用同一套权限口径：侧边栏按 sys_menu.permission_code 过滤，
//   这里写死不过滤就会出现「侧边栏没有这个菜单、首页却有入口」且点进去 403 的割裂。
//   权限码与 V2 种子里 sys_menu 的 permission_code 一一对应。
const visibleShortcuts = computed(() =>
  shortcuts.filter((item) => !item.permission || userStore.hasPermission(item.permission))
)

function go(item: { name: string; path: string }) {
  router.push(item.path).catch(() => {
    ElMessage.warning(`${item.name} 模块待开发`)
  })
}

/* ---------------------------------------------------------------- 生命周期 */
onMounted(() => {
  now.value = formatTime(true)
  today.value = formatTime(true).split(' ')[0]
  clock.value = formatTime(false)
  timer = setInterval(() => {
    now.value = formatTime(true)
    today.value = formatTime(true).split(' ')[0]
    clock.value = formatTime(false)
  }, 1000)
  checkHealth()
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<style lang="scss" scoped>
@import '@/styles/variables.scss';

.erp-home {
  padding: $base-page-padding;
}

/*
 * ★ 卡片本体（半透明白底 + 模糊 + 高光描边 + 多层投影）由全局
 *   .erp-glass-card（src/styles/aurora.scss）负责 ——
 *   这里只管卡片**内部**的排版，别再写 background / border / box-shadow，
 *   否则 scoped 优先级更高会把玻璃材质顶掉。
 */
.section-card {
  margin-bottom: $base-page-padding;
}

/* ------------------------------------------------------------------
 * ★ 首页 Hero：左侧文案 + 右侧粒子屏幕（Particle Morph 首屏主角）
 *   只加布局，玻璃底/边框/阴影沿用全局 .erp-hero（src/styles/aurora.scss）。
 * ---------------------------------------------------------------- */
.erp-hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(260px, 34%);
  align-items: center;
  gap: 24px;
  min-height: 250px;
}

.erp-hero__copy {
  min-width: 0;
}

/* 粒子屏幕：深色圆角块，与浅色玻璃卡片形成对比，粒子颜色才亮得起来 */
.erp-hero__stage {
  position: relative;
  align-self: stretch;
  min-height: 190px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 16px;
  background: #05060f;
  box-shadow:
    0 10px 26px rgba(12, 18, 40, 0.18),
    inset 0 1px 0 rgba(255, 255, 255, 0.14);
}

/* 切换图形的指示点：文档示例的 tablist，去掉默认按钮样式 */
.erp-hero__dots {
  position: absolute;
  right: 0;
  bottom: 10px;
  left: 0;
  z-index: 1;
  display: flex;
  justify-content: center;
  gap: 8px;
  pointer-events: auto;

  button {
    width: 24px;
    height: 14px;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;

    &::after {
      content: '';
      display: block;
      width: 100%;
      height: 3px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.28);
      transition: background 0.2s ease, transform 0.2s ease;
    }

    &:hover::after {
      background: rgba(255, 255, 255, 0.6);
    }

    &.is-active::after {
      background: #fff;
    }

    &:focus-visible {
      outline: 2px solid rgba(255, 255, 255, 0.8);
      outline-offset: 2px;
      border-radius: 4px;
    }
  }
}

/* 手机：上下堆叠；点数在组件内自动降为 2500，且不响应鼠标推力 */
@media (max-width: 768px) {
  .erp-hero {
    grid-template-columns: minmax(0, 1fr);
    gap: 18px;
  }

  .erp-hero__stage {
    min-height: 220px;
  }

  /*
   * ★ 粒子图形的切换指示点：手机上没有鼠标，小横条点不准 ——
   *   可点范围撑到 44×44，视觉上还是那条小横杠。
   *   （断点用 768 而不是 767：平板也是手指操作。）
   */
  .erp-hero__dots {
    bottom: 2px;
    gap: 2px;

    button {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 44px;
      height: 44px;

      &::after {
        width: 24px;
      }
    }
  }
}

/*
 * ★ 描述表格的 label 列不许折行
 *   el-descriptions 的 label 列宽是内容自适应的，中文可以在任意字之间断行，
 *   于是浏览器把 label 列压到「一个字」宽 —— 「前端框架」被折成
 *   「前端框 / 架」两行（390 / 820 / 1440 三个视口全都会）。
 *   label 设 nowrap 后，它的最小宽度就是整段文字的宽度，列不会再被压扁。
 */
.erp-home :deep(.el-descriptions__label) {
  white-space: nowrap;
}

.section-title {
  font-weight: 600;
  font-size: $base-font-size-big;
  color: var(--erp-aurora-ink);
}

.shortcut {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 18px 8px;
  border-radius: 14px;
  cursor: pointer;
  text-align: center;

  &:hover {
    background-color: rgba(var(--el-color-primary-rgb), 0.06);
    transform: translateY(-2px);
  }

  /* 图标的玻璃底座：半透明白 + 1px 高光边 + 轻投影 */
  .shortcut-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 52px;
    height: 52px;
    border: 1px solid rgba(255, 255, 255, 0.86);
    border-radius: 16px;
    background: linear-gradient(
      140deg,
      rgba(255, 255, 255, 0.9) 0%,
      rgba(255, 255, 255, 0.42) 100%
    );
    box-shadow:
      0 6px 16px rgba(var(--el-color-primary-rgb), 0.12),
      inset 0 1px 0 rgba(255, 255, 255, 0.95);
    color: var(--el-color-primary);
    transition:
      transform 0.3s cubic-bezier(0.34, 1.4, 0.64, 1),
      box-shadow 0.3s ease;

    :deep(.el-icon) {
      font-size: 24px;
    }
  }

  /* hover：底座轻微浮起并透出一圈主色光晕（克制，不做夸张动效） */
  &:hover .shortcut-icon {
    transform: translateY(-3px);
    box-shadow:
      0 12px 24px rgba(var(--el-color-primary-rgb), 0.2),
      0 0 0 4px rgba(var(--el-color-primary-rgb), 0.08),
      inset 0 1px 0 rgba(255, 255, 255, 0.95);
  }

  .shortcut-name {
    font-size: $base-font-size-default;
    font-weight: 600;
    color: var(--erp-aurora-ink);
  }

  .shortcut-desc {
    font-size: $base-font-size-small;
    color: var(--erp-aurora-ink-soft);
  }
}

.health-detail {
  margin-left: 8px;
  font-size: $base-font-size-small;
  color: var(--erp-aurora-ink-soft);
}

.tips {
  margin: 0;
  padding-left: 18px;
  color: var(--erp-aurora-ink-soft);
  font-size: $base-font-size-default;
  line-height: 1.9;

  code {
    padding: 1px 5px;
    border-radius: 4px;
    background-color: rgba(var(--el-color-primary-rgb), 0.08);
    color: var(--el-color-primary);
  }
}

/* ============================================================
 * ★ 手机适配（≤767px）
 *   电脑版一行没动，这里只补手机上的排版：
 *   留白 16px、区块间距 16px、标题层级缩到手机上合适的字号。
 * ============================================================ */
@media (max-width: 767px) {
  /* 左右留白 16px */
  .erp-home {
    padding: 16px;
  }

  /* Hero：留白收紧，别把内容挤成一条缝 */
  .erp-hero {
    min-height: 0;
    gap: 14px;
    margin-bottom: 16px;
    padding: 20px 16px;
  }

  /* 主标题 30px（电脑上是 clamp 的大标题，手机上要收） */
  .erp-hero__title {
    font-size: 30px;
    line-height: 1.25;
  }

  /* 副标题 15px */
  .erp-hero__sub {
    font-size: 15px;
    line-height: 1.7;
  }

  .erp-hero__meta {
    margin-top: 12px;
  }

  /* 粒子屏幕压扁一点，把首屏留给文字和入口 */
  .erp-hero__stage {
    min-height: 160px;
    border-radius: 14px;
  }

  /*
   * 指示点：手机上没有鼠标，小横条点不准 ——
   * 可点范围撑到 44×44，视觉上还是那条小横杠。
   */
  /* 区块之间 16px，区块标题 20px */
  .section-card {
    margin-bottom: 16px;
  }

  .section-title {
    font-size: 20px;
  }

  /* 快捷入口：两列（图标入口），每个格子的可点范围 ≥44×44 */
  .shortcut {
    min-height: 96px;
    padding: 14px 6px;
    gap: 6px;
  }

  .shortcut-desc {
    font-size: 12px;
    line-height: 1.5;
  }

  /* 说明列表：手机上字号 14px、行距松一点 */
  .tips {
    font-size: 14px;
    line-height: 1.8;
  }

  /* 健康状态明细另起一行，别和标签挤在一行里看不清 */
  .health-detail {
    display: block;
    margin-left: 0;
    margin-top: 4px;
  }
}
</style>
