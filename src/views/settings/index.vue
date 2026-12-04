<template>
  <div class="erp-page">
    <!-- ============ 外观 ============ -->
    <el-card shadow="never" class="erp-page__card">
      <template #header>
        <div class="erp-page__header">
          <span class="erp-page__title">外观设置</span>
          <span class="erp-page__hint">选择即时生效，保存在浏览器本地</span>
        </div>
      </template>

      <el-form label-width="110px" label-position="left">
        <el-form-item label="主题风格">
          <div class="theme-list">
            <div
              v-for="preset in THEME_PRESETS"
              :key="preset.name"
              class="theme-item"
              :class="{ 'is-active': themeName === preset.name }"
              @click="selectTheme(preset)"
            >
              <div class="theme-item__swatch" :style="{ background: preset.primary }" />
              <div class="theme-item__meta">
                <div class="theme-item__label">{{ preset.label }}</div>
                <div class="theme-item__code">{{ preset.primary }}</div>
              </div>
              <el-icon v-if="themeName === preset.name" class="theme-item__check">
                <Check />
              </el-icon>
            </div>
          </div>
        </el-form-item>

        <el-form-item label="导航布局">
          <el-radio-group v-model="layout" @change="handleLayoutChange">
            <el-radio-button value="vertical">侧边菜单</el-radio-button>
            <el-radio-button value="horizontal">顶部菜单</el-radio-button>
          </el-radio-group>
        </el-form-item>

        <el-form-item label="顶栏">
          <el-radio-group v-model="header" @change="handleHeaderChange">
            <el-radio-button value="fixed">固定</el-radio-button>
            <el-radio-button value="none">随页面滚动</el-radio-button>
          </el-radio-group>
        </el-form-item>

        <el-form-item label="多标签页">
          <el-switch v-model="tabsBar" @change="handleTabsBarChange" />
          <span class="erp-page__field-hint">关闭后顶部不再显示已打开页面的标签条</span>
        </el-form-item>

        <el-form-item label="侧边栏">
          <el-switch v-model="collapse" @change="handleCollapseChange" />
          <span class="erp-page__field-hint">折叠后只显示图标，把宽度让给内容区</span>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- ============ 账号 ============ -->
    <el-row :gutter="16">
      <el-col :xs="24" :md="14">
        <el-card shadow="never" class="erp-page__card">
          <template #header>
            <span class="erp-page__title">账号与安全</span>
          </template>
          <el-descriptions :column="1" border>
            <el-descriptions-item label="显示名称">
              {{ userStore.userInfo?.displayName || "-" }}
            </el-descriptions-item>
            <el-descriptions-item label="账号 ID">
              {{ userStore.userInfo?.userId || "-" }}
            </el-descriptions-item>
            <el-descriptions-item label="邮箱">
              {{ userStore.userInfo?.email || "-" }}
            </el-descriptions-item>
            <el-descriptions-item label="平台角色">
              <el-tag
                v-for="role in userStore.userInfo?.platformRoles || []"
                :key="role"
                size="small"
                class="erp-page__tag"
              >
                {{ role }}
              </el-tag>
              <span v-if="!(userStore.userInfo?.platformRoles || []).length">-</span>
            </el-descriptions-item>
            <el-descriptions-item label="权限码">
              <span class="erp-page__count">
                共 {{ userStore.permissionCodes.length }} 项
              </span>
              <el-link type="primary" :underline="false" @click="goProfile">
                去个人中心查看
              </el-link>
            </el-descriptions-item>
          </el-descriptions>

          <div class="erp-page__actions">
            <el-button type="primary" @click="goProfile">修改密码</el-button>
            <el-button @click="handleLogout">退出登录</el-button>
          </div>
        </el-card>
      </el-col>

      <el-col :xs="24" :md="10">
        <el-card shadow="never" class="erp-page__card">
          <template #header>
            <span class="erp-page__title">关于</span>
          </template>
          <el-descriptions :column="1" border>
            <el-descriptions-item label="前端版本">
              {{ pkg.version }}
            </el-descriptions-item>
            <el-descriptions-item label="Vue">{{ versions.vue }}</el-descriptions-item>
            <el-descriptions-item label="Vite">{{ versions.vite }}</el-descriptions-item>
            <el-descriptions-item label="Element Plus">
              {{ versions.elementPlus }}
            </el-descriptions-item>
            <el-descriptions-item label="Pinia">{{ versions.pinia }}</el-descriptions-item>
            <el-descriptions-item label="鉴权方式">
              Spring Session + Cookie
            </el-descriptions-item>
          </el-descriptions>
          <p class="erp-page__note">
            二次开发请先读 <code>docs/extend.md</code>；公共组件用法见「组件示例」菜单。
          </p>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts">
/**
 * ★ 系统设置 / 偏好设置
 *
 *   做三件事：
 *   1. 外观：主题色、布局、顶栏、标签页、侧边栏 —— 改完立刻生效并持久化到 localStorage
 *   2. 账号：当前登录信息 + 改密码 / 退出入口
 *   3. 关于：版本信息，方便交付时确认前端构建版本
 */
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import { Check } from "@element-plus/icons-vue";
import { useSettingsStore } from "@/stores/settings";
import { useUserStore } from "@/stores/user";
import {
  THEME_PRESETS,
  applyPrimaryColor,
  loadThemePreference,
  saveThemePreference,
} from "@/utils/theme";
import pkg from "../../../package.json";

defineOptions({
  name: "SettingsIndex",
});

const router = useRouter();
const settingsStore = useSettingsStore();
const userStore = useUserStore();

const versions = {
  vue: pkg.dependencies.vue?.replace("^", "") || "-",
  vite: pkg.devDependencies.vite?.replace("^", "") || "-",
  elementPlus: pkg.dependencies["element-plus"]?.replace("^", "") || "-",
  pinia: pkg.dependencies.pinia?.replace("^", "") || "-",
};

const themeName = ref<string>("default");
const layout = ref<string>(settingsStore.layout);
const header = ref<string>(settingsStore.header);
const tabsBar = ref<boolean>(settingsStore.tabsBar);
const collapse = ref<boolean>(settingsStore.collapse);

/** 把当前偏好写回 localStorage（key 与主题抽屉保持一致，两边互不覆盖） */
const persist = () => {
  saveThemePreference({
    name: themeName.value,
    layout: layout.value,
    header: header.value,
    tabsBar: tabsBar.value,
  });
};

const applyTheme = (name: string) => {
  const preset = THEME_PRESETS.find((item) => item.name === name) || THEME_PRESETS[0];
  themeName.value = preset.name;
  applyPrimaryColor(preset.primary);
  // 兼容上游主题抽屉：它靠 body 上的 class 记录风格
  document.body.className = `vue-admin-better-theme-${preset.name}`;
};

const selectTheme = (preset: (typeof THEME_PRESETS)[number]) => {
  applyTheme(preset.name);
  persist();
  ElMessage.success(`已切换为「${preset.label}」`);
};

const handleLayoutChange = (value: string) => {
  settingsStore.changeLayout(value);
  persist();
};

const handleHeaderChange = (value: string) => {
  settingsStore.changeHeader(value);
  persist();
};

const handleTabsBarChange = (value: boolean) => {
  settingsStore.changeTabsBar(value);
  persist();
};

const handleCollapseChange = (value: boolean) => {
  if (value) settingsStore.foldSideBar();
  else settingsStore.openSideBar();
};

const goProfile = () => router.push("/profile/index");

const handleLogout = async () => {
  await userStore.logout();
};

onMounted(() => {
  const saved = loadThemePreference();
  if (saved?.name) {
    applyTheme(saved.name);
  } else {
    applyTheme(themeName.value);
  }
  // store 里的值可能来自 theme.config，回填一次到表单
  layout.value = settingsStore.layout;
  header.value = settingsStore.header;
  tabsBar.value = settingsStore.tabsBar;
  collapse.value = settingsStore.collapse;
});
</script>

<style lang="scss" scoped>
.erp-page {
  padding: $base-padding;

  &__card {
    margin-bottom: $base-padding;
  }

  &__header {
    display: flex;
    align-items: baseline;
    gap: 10px;
  }

  &__title {
    font-size: 15px;
    font-weight: 600;
  }

  &__hint {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__field-hint {
    margin-left: 10px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__tag + &__tag {
    margin-left: 6px;
  }

  &__count {
    margin-right: 12px;
  }

  &__actions {
    margin-top: 16px;
    display: flex;
    gap: 8px;
  }

  &__note {
    margin: 12px 0 0;
    font-size: 12px;
    line-height: 1.7;
    color: var(--el-text-color-secondary);

    code {
      padding: 1px 4px;
      border-radius: 3px;
      background: var(--el-fill-color-light);
    }
  }
}

.theme-list {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.theme-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 190px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    border-color: var(--el-color-primary);
  }

  &.is-active {
    border-color: var(--el-color-primary);
    box-shadow: 0 0 0 1px var(--el-color-primary) inset;
  }

  &__swatch {
    width: 28px;
    height: 28px;
    border-radius: 6px;
  }

  &__meta {
    line-height: 1.4;
  }

  &__label {
    font-size: 13px;
    color: var(--el-text-color-primary);
  }

  &__code {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__check {
    position: absolute;
    top: 6px;
    right: 6px;
    color: var(--el-color-primary);
  }
}
</style>
