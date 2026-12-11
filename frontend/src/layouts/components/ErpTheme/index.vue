<template>
  <span v-if="themeBar">
    <!-- 直接使用图标组件，不再包裹在el-icon中 -->
    <Brush class="nav-icon" title="主题配置" @click="handleOpenTheme" />

    <el-drawer
      v-model="drawerVisible"
      append-to-body
      class="erp-theme-drawer"
      direction="rtl"
      size="320px"
      title="主题配置"
    >
      <el-scrollbar class="theme-drawer-scroll">
        <div class="theme-config-container">
          <div class="config-section">
            <div class="section-header">
              <el-icon><Picture /></el-icon>
              <span>主题风格</span>
            </div>
            <div class="theme-options">
              <!-- ★ 主题卡片按 THEME_PRESETS 渲染：预览里能直接看出
                   该主题的配套色场（底板渐变 + 侧边栏色调），而不只是一个色块。 -->
              <div
                v-for="preset in presets"
                :key="preset.name"
                class="theme-option"
                :class="{ active: theme.name === preset.name }"
                @click="handleSelectTheme(preset.name)"
              >
                <div class="theme-preview" :style="previewStyle(preset)">
                  <div
                    class="preview-sidebar"
                    :style="{ background: previewSidebarStyle(preset) }"
                  ></div>
                  <div class="preview-main">
                    <div
                      class="preview-header"
                      :style="{ background: preset.primary }"
                    ></div>
                    <div class="preview-content"></div>
                  </div>
                </div>
                <div class="theme-meta">
                  <span class="theme-name">{{ preset.label }}</span>
                  <span class="theme-desc">{{ preset.desc }}</span>
                </div>
              </div>
            </div>
          </div>

          <div class="config-section">
            <div class="section-header">
              <el-icon><Grid /></el-icon>
              <span>布局设置</span>
            </div>
            <div class="layout-options">
              <div
                class="layout-option"
                :class="{ active: theme.layout === 'vertical' }"
                @click="
                  theme.layout = 'vertical';
                  handleApplyTheme();
                "
              >
                <div class="layout-preview vertical-layout">
                  <div class="preview-header"></div>
                  <div class="preview-sidebar"></div>
                  <div class="preview-content"></div>
                </div>
                <span class="layout-name">纵向布局</span>
              </div>
              <div
                class="layout-option"
                :class="{ active: theme.layout === 'horizontal' }"
                @click="
                  theme.layout = 'horizontal';
                  handleApplyTheme();
                "
              >
                <div class="layout-preview horizontal-layout">
                  <div class="preview-header"></div>
                  <div class="preview-main">
                    <div class="preview-sidebar"></div>
                    <div class="preview-content"></div>
                  </div>
                </div>
                <span class="layout-name">横向布局</span>
              </div>
            </div>
          </div>

          <div class="config-section">
            <div class="section-header">
              <el-icon><Setting /></el-icon>
              <span>功能设置</span>
            </div>
            <div class="feature-options">
              <div class="feature-item">
                <div class="feature-info">
                  <span class="feature-name">固定头部</span>
                  <span class="feature-desc">头部始终固定在页面顶部</span>
                </div>
                <el-switch
                  v-model="theme.header"
                  active-value="fixed"
                  inactive-value="noFixed"
                  @change="handleApplyTheme"
                />
              </div>
              <div class="feature-item">
                <div class="feature-info">
                  <span class="feature-name">多标签页</span>
                  <span class="feature-desc">开启页面标签页功能</span>
                </div>
                <el-switch
                  v-model="theme.tabsBar"
                  active-value="true"
                  inactive-value="false"
                  @change="handleApplyTheme"
                />
              </div>
            </div>
          </div>
        </div>
      </el-scrollbar>

      <template #footer>
        <el-button type="primary" @click="handleSaveTheme">保存设置</el-button>
        <el-button @click="drawerVisible = false">关闭</el-button>
      </template>
    </el-drawer>
  </span>
</template>

<script>
// ★ ERP 模板改造点：Vuex → Pinia（Options API 组件用 setup() 取出 store 实例）
import { useSettingsStore } from "@/stores/settings";
import { layout as defaultLayout } from "@/config";
import { Brush, Picture, Grid, Setting } from "@element-plus/icons-vue";
// ★ 主题换色工具：早期版本只切 body 的 class，但仓库里没有对应的 CSS
//   （src/styles/themes/*.scss 是空文件），所以点了主题一点变化都没有。
//   真正生效的做法是改 Element Plus 的 CSS 变量 --el-color-primary，
//   再由 applyTheme() 把整套「色场」写进 :root —— 底板 / 侧边栏 / 卡片一起变。
import {
  THEME_PRESETS,
  applyTheme,
  saveThemePreference,
  loadThemePreference,
} from "@/utils/theme";

export default {
  name: "ErpTheme",
  components: {
    Brush,
    Picture,
    Grid,
    Setting,
  },
  setup() {
    const settingsStore = useSettingsStore();
    return { settingsStore };
  },
  data() {
    return {
      drawerVisible: false,
      presets: THEME_PRESETS,
      theme: {
        name: "default",
        layout: "",
        header: "fixed",
        tabsBar: "true",
      },
    };
  },
  computed: {
    layout() {
      return this.settingsStore.layout;
    },
    header() {
      return this.settingsStore.header;
    },
    tabsBar() {
      return this.settingsStore.tabsBar;
    },
    themeBar() {
      return this.settingsStore.themeBar;
    },
  },
  created() {
    // ★ 兼容老偏好：localStorage 里存的是 {name, layout, header, tabsBar}，
    //   字段可能缺失、类型可能是布尔或字符串 —— 逐个兜底，绝不抛错。
    const saved = loadThemePreference();
    if (saved) {
      this.theme = {
        name: this.presets.some((item) => item.name === saved.name)
          ? saved.name
          : "default",
        layout: saved.layout || this.layout,
        header: saved.header || this.header,
        tabsBar:
          saved.tabsBar === true || saved.tabsBar === "true" ? "true" : "false",
      };
      this.handleApplyTheme();
    } else {
      this.theme.layout = this.layout;
      this.theme.header = this.header;
      this.theme.tabsBar =
        this.tabsBar === true || this.tabsBar === "true" ? "true" : "false";
    }
  },
  methods: {
    changeLayout(layout) {
      this.settingsStore.changeLayout(layout);
    },
    changeHeader(header) {
      this.settingsStore.changeHeader(header);
    },
    changeTabsBar(tabsBar) {
      this.settingsStore.changeTabsBar(tabsBar);
    },
    handleIsMobile() {
      return document.body.getBoundingClientRect().width - 1 < 992;
    },
    handleOpenTheme() {
      this.drawerVisible = true;
    },
    /** 主题卡片的预览底：直接把该主题的底板色场画出来 */
    previewStyle(preset) {
      const field = preset.field;
      return {
        backgroundColor: field.base,
        backgroundImage: [
          `radial-gradient(70% 80% at 18% 22%, ${field.spots[0]}, transparent 72%)`,
          `radial-gradient(80% 80% at 88% 26%, ${field.spots[1]}, transparent 72%)`,
          `radial-gradient(80% 80% at 84% 92%, ${field.spots[3]}, transparent 72%)`,
          `radial-gradient(70% 70% at 12% 92%, ${field.spots[2]}, transparent 72%)`,
          `radial-gradient(60% 90% at 0% 50%, ${field.edge}, transparent 76%)`,
        ].join(", "),
      };
    },
    /** 预览里的侧边栏：磨砂白 + 该主题的玻璃染色 */
    previewSidebarStyle(preset) {
      return `linear-gradient(180deg, rgba(255,255,255,0.6), rgba(255,255,255,0.32)), ${preset.field.sideTint}`;
    },
    /**
     * ★ 真正的「换肤」：主色 + 配套色场一起换。
     *   只换 --el-color-primary 的话，底板渐变 / 侧边栏 / 卡片都纹丝不动，
     *   观感上就是「按钮变了个色」而不是「换了套皮肤」。
     */
    handleApplyTheme(closeDrawer = false) {
      const { name, layout, header, tabsBar } = this.theme;
      const preset =
        THEME_PRESETS.find((item) => item.name === name) || THEME_PRESETS[0];
      applyTheme(preset);
      // 持久化（用统一工具写，避免和 main.ts 启动时的恢复逻辑格式不一致）
      saveThemePreference({ name, layout, header, tabsBar });
      if (!this.handleIsMobile()) this.changeLayout(layout);
      this.changeHeader(header);
      this.changeTabsBar(tabsBar === true || tabsBar === "true");
      const body = document.body;
      body.classList.remove(
        "erp-theme-default",
        "erp-theme-green",
        "erp-theme-glory"
      );
      body.classList.add(`erp-theme-${name}`);
      if (closeDrawer) this.drawerVisible = false;
    },
    /** 选主题：即时生效，但抽屉不关（要能看见变化） */
    handleSelectTheme(name) {
      this.theme.name = name;
      this.handleApplyTheme(false);
    },
    handleSaveTheme() {
      this.handleApplyTheme(true);
    },
  },
};
</script>

<style lang="scss" scoped>
/* 移除自定义主题图标样式，使用ErpNav中定义的统一样式 */

@mixin right-bar {
  position: fixed;
  right: 0;
  z-index: $base-z-index;
  width: 60px;
  min-height: 60px;
  text-align: center;
  cursor: pointer;
  background: $base-color-blue;
  border-radius: $base-border-radius;

  > div {
    padding-top: 10px;
    border-bottom: 0 !important;

    &:hover {
      opacity: 0.9;
    }

    & + div {
      border-top: 1px solid $base-color-white;
    }

    p {
      padding: 0;
      margin: 0;
      font-size: $base-font-size-small;
      line-height: 30px;
      color: $base-color-white;
    }
  }
}

.theme-setting {
  @include right-bar;

  top: calc((100vh - 110px) / 2);

  :deep() {
    svg:not(:root).svg-inline--fa {
      display: block;
      margin-right: auto;
      margin-left: auto;
      color: $base-color-white;
    }

    .svg-icon {
      display: block;
      margin-right: auto;
      margin-left: auto;
      font-size: 20px;
      color: $base-color-white;
      fill: $base-color-white;
    }
  }
}

/* ============================================================
 * 面板主体：玻璃质感 + 墨色文字
 * ========================================================== */

.theme-drawer-scroll {
  height: calc(100vh - 150px);
}

.theme-config-container {
  .config-section {
    margin-bottom: 26px;

    .section-header {
      display: flex;
      align-items: center;
      margin-bottom: 14px;
      padding-bottom: 8px;
      border-bottom: 1px solid rgba(21, 30, 51, 0.1);

      i {
        margin-right: 8px;
        font-size: 16px;
        color: var(--el-color-primary);
      }

      span {
        font-size: 15px;
        font-weight: 600;
        color: var(--erp-aurora-ink);
      }
    }

    /* ---- 主题风格卡片 ---- */
    .theme-options {
      display: flex;
      flex-direction: column;
      gap: 12px;

      .theme-option {
        display: flex;
        align-items: center;
        padding: 10px;
        border: 1px solid rgba(21, 30, 51, 0.1);
        border-radius: 14px;
        cursor: pointer;
        background-color: rgba(255, 255, 255, 0.55);
        box-shadow: 0 4px 14px rgba(24, 34, 58, 0.06);
        transition: all 0.25s ease;

        &:hover {
          border-color: var(--el-color-primary);
          transform: translateY(-1px);
          box-shadow: 0 8px 20px rgba(24, 34, 58, 0.12);
        }

        &.active {
          border-color: var(--el-color-primary);
          background-color: rgba(255, 255, 255, 0.8);
          box-shadow:
            0 8px 22px rgba(24, 34, 58, 0.14),
            0 0 0 3px rgba(var(--el-color-primary-rgb), 0.12);
        }

        .theme-meta {
          display: flex;
          flex-direction: column;
          margin-left: 12px;

          .theme-name {
            font-size: 14px;
            font-weight: 600;
            color: var(--erp-aurora-ink);
          }

          .theme-desc {
            margin-top: 2px;
            font-size: 12px;
            color: var(--erp-aurora-ink-soft);
          }
        }
      }
    }

    /* ---- 布局卡片 ---- */
    .layout-options {
      display: flex;
      flex-direction: column;
      gap: 12px;

      .layout-option {
        display: flex;
        align-items: center;
        padding: 10px;
        border: 1px solid rgba(21, 30, 51, 0.1);
        border-radius: 14px;
        cursor: pointer;
        background-color: rgba(255, 255, 255, 0.55);
        transition: all 0.25s ease;

        &:hover {
          border-color: var(--el-color-primary);
          transform: translateY(-1px);
          box-shadow: 0 8px 20px rgba(24, 34, 58, 0.12);
        }

        &.active {
          border-color: var(--el-color-primary);
          background-color: rgba(255, 255, 255, 0.8);
          box-shadow:
            0 8px 22px rgba(24, 34, 58, 0.14),
            0 0 0 3px rgba(var(--el-color-primary-rgb), 0.12);
        }

        .layout-name {
          font-size: 14px;
          font-weight: 500;
          color: var(--erp-aurora-ink);
        }
      }
    }

    /* ---- 功能开关 ---- */
    .feature-options {
      .feature-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px 0;
        border-bottom: 1px solid rgba(21, 30, 51, 0.08);

        &:last-child {
          border-bottom: none;
        }

        .feature-info {
          flex: 1;
          margin-right: 16px;

          .feature-name {
            display: block;
            font-size: 14px;
            font-weight: 500;
            color: var(--erp-aurora-ink);
            margin-bottom: 4px;
          }

          .feature-desc {
            display: block;
            font-size: 12px;
            color: var(--erp-aurora-ink-soft);
            line-height: 1.4;
          }
        }
      }
    }
  }
}

/* ============================================================
 * 预览缩略图
 * ========================================================== */

.theme-preview {
  position: relative;
  flex: 0 0 auto;
  width: 76px;
  height: 48px;
  overflow: hidden;
  border-radius: 10px;
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.75),
    0 4px 12px rgba(24, 34, 58, 0.14);

  .preview-sidebar {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 17px;
    border-right: 1px solid rgba(255, 255, 255, 0.7);
  }

  .preview-main {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    left: 17px;

    .preview-header {
      height: 9px;
    }

    .preview-content {
      position: absolute;
      top: 13px;
      right: 5px;
      bottom: 5px;
      left: 5px;
      border-radius: 4px;
      background-color: rgba(255, 255, 255, 0.62);
      box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.8);
    }
  }
}

.layout-preview {
  position: relative;
  flex: 0 0 auto;
  width: 68px;
  height: 44px;
  margin-right: 12px;
  overflow: hidden;
  border-radius: 8px;
  background-color: #f4f6fb;
  box-shadow: inset 0 0 0 1px rgba(21, 30, 51, 0.1);

  .preview-header {
    height: 9px;
    background: var(--el-color-primary);
  }

  .preview-sidebar {
    background: rgba(255, 255, 255, 0.72);
  }

  .preview-content {
    background: #ffffff;
  }

  &.vertical-layout {
    .preview-sidebar {
      position: absolute;
      top: 9px;
      bottom: 0;
      left: 0;
      width: 14px;
    }

    .preview-content {
      position: absolute;
      top: 13px;
      right: 5px;
      bottom: 5px;
      left: 19px;
      border-radius: 3px;
    }
  }

  &.horizontal-layout {
    .preview-main {
      position: absolute;
      top: 9px;
      right: 0;
      bottom: 0;
      left: 0;

      .preview-sidebar {
        height: 6px;
      }

      .preview-content {
        position: absolute;
        top: 12px;
        right: 5px;
        bottom: 5px;
        left: 5px;
        border-radius: 3px;
      }
    }
  }
}
</style>

<style lang="scss">
/* ============================================================
 * 抽屉本体（挂在 body 上，不受 scoped 限制）
 * ========================================================== */

.el-drawer.erp-theme-drawer {
  --el-drawer-bg-color: rgba(255, 255, 255, 0.74);
  border-left: 1px solid rgba(255, 255, 255, 0.75);
  box-shadow: -18px 0 48px rgba(24, 34, 58, 0.18);

  @supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
    backdrop-filter: blur(26px) saturate(180%);
    -webkit-backdrop-filter: blur(26px) saturate(180%);
  }

  .el-drawer__header {
    margin-bottom: 0;
    padding: 18px 20px 14px;
    border-bottom: 1px solid rgba(21, 30, 51, 0.1);
    color: var(--erp-aurora-ink);
    font-weight: 600;
  }

  .el-drawer__body {
    padding: 16px 20px 8px;
    overflow: hidden;
  }

  .el-drawer__footer {
    position: static;
    width: auto;
    height: auto;
    padding: 12px 20px 16px;
    border-top: 1px solid rgba(21, 30, 51, 0.1);
  }
}

/* 不支持 backdrop-filter → 回落实心，保证可读 */
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .el-drawer.erp-theme-drawer {
    --el-drawer-bg-color: rgba(248, 250, 252, 0.98);
  }
}

.el-drawer__wrapper {
  outline: none !important;

  * {
    outline: none !important;
  }
}

.erp-color-picker {
  .el-color-dropdown__link-btn {
    display: none;
  }
}
</style>
