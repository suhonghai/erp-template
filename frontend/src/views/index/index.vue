<template>
  <div class="erp-home">
    <!-- ============ 欢迎条 ============ -->
    <div class="welcome-bar">
      <div class="welcome-main">
        <h2 class="welcome-title">{{ greeting }}，{{ displayName }}</h2>
        <p class="welcome-sub">
          {{ today }}<span v-if="roleText"> · {{ roleText }}</span>
        </p>
      </div>
    </div>

    <!-- ============ 快捷入口 ============ -->
    <el-card shadow="never" class="section-card">
      <template #header>
        <span class="section-title">快捷入口</span>
      </template>
      <el-row :gutter="16">
        <el-col
          v-for="item in shortcuts"
          :key="item.path"
          :xs="12"
          :sm="8"
          :md="6"
          :lg="4"
        >
          <div class="shortcut" @click="go(item)">
            <el-icon class="shortcut-icon"><component :is="item.icon" /></el-icon>
            <div class="shortcut-name">{{ item.name }}</div>
            <div class="shortcut-desc">{{ item.desc }}</div>
          </div>
        </el-col>
      </el-row>
    </el-card>

    <!-- ============ 系统信息 + 开发提示 ============ -->
    <el-row :gutter="16">
      <el-col :xs="24" :md="13">
        <el-card shadow="never" class="section-card">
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
        <el-card shadow="never" class="section-card">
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
import { ElMessage } from 'element-plus'
import {
  Key,
  List,
  User,
} from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'
import pkg from '../../../package.json'

const router = useRouter()
const userStore = useUserStore()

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
  { name: '用户管理', desc: '账号与角色', path: '/system/user', icon: User },
  { name: '角色权限', desc: '角色与菜单分配', path: '/system/role', icon: Key },
  { name: '菜单管理', desc: '侧边栏菜单配置', path: '/system/menu', icon: List },
]

function go(item: { name: string; path: string }) {
  router.push(item.path).catch(() => {
    ElMessage.warning(`${item.name} 模块待开发`)
  })
}

/* ---------------------------------------------------------------- 生命周期 */
onMounted(() => {
  now.value = formatTime(true)
  today.value = formatTime(true).split(' ')[0]
  timer = setInterval(() => {
    now.value = formatTime(true)
    today.value = formatTime(true).split(' ')[0]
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
  padding: $base-padding;
}

.welcome-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: $base-padding;
  padding: 20px 24px;
  border-radius: $base-border-radius;
  background: linear-gradient(135deg, $base-color-default 0%, #66b1ff 100%);
  color: #fff;
  box-shadow: $base-box-shadow;

  .welcome-title {
    margin: 0 0 6px;
    font-size: $base-font-size-max;
    font-weight: 600;
  }

  .welcome-sub {
    margin: 0;
    font-size: $base-font-size-default;
    opacity: 0.9;
  }
}

.section-card {
  margin-bottom: $base-padding;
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
}

.shortcut {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 18px 8px;
  border-radius: $base-border-radius;
  cursor: pointer;
  transition: $base-transition;
  text-align: center;

  &:hover {
    background-color: rgba(64, 158, 255, 0.08);
    transform: translateY(-2px);
  }

  .shortcut-icon {
    font-size: 28px;
    color: $base-color-default;
  }

  .shortcut-name {
    font-size: $base-font-size-default;
    font-weight: 600;
    color: $base-font-color;
  }

  .shortcut-desc {
    font-size: $base-font-size-small;
    color: #909399;
  }
}

.health-detail {
  margin-left: 8px;
  font-size: $base-font-size-small;
  color: #909399;
}

.tips {
  margin: 0;
  padding-left: 18px;
  color: $base-font-color;
  font-size: $base-font-size-default;
  line-height: 1.9;

  code {
    padding: 1px 5px;
    border-radius: 3px;
    background-color: #f5f7fa;
    color: $base-color-default;
  }
}
</style>
