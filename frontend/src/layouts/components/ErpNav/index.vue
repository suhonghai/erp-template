<template>
  <div class="nav-container erp-glass">
    <el-row :gutter="15">
      <el-col :lg="12" :md="12" :sm="12" :xl="12" :xs="8">
        <div class="left-panel">
          <!--
            ★ 手机/平板：抽屉菜单按钮。
              电脑版（>1023）隐藏 —— 侧边栏本来就常驻，不需要。
            ★ 用真 <button> 而不是图标组件：可点范围能撑到 44×44，
              键盘也能 Tab 到（图标组件只是个 <i>）。
          -->
          <button
            type="button"
            class="nav-icon erp-drawer-toggle"
            aria-label="打开菜单"
            title="菜单"
            @click="toggleMobileMenu"
          >
            <!--
              自绘的「三横线」汉堡按钮：
              Element 的 Menu 图标是 4 个方块（看着像应用宫格），
              用来表示「侧边菜单」容易被认成「切换布局」。
            -->
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <line x1="4" y1="7" x2="20" y2="7" />
              <line x1="4" y1="12" x2="20" y2="12" />
              <line x1="4" y1="17" x2="20" y2="17" />
            </svg>
          </button>

          <!--
            ★ 抽屉布局：侧边栏收进抽屉了，顶栏补一个 logo，
              否则手机上打开的第一屏连「这是哪个系统」都看不到。
          -->
          <router-link to="/" class="erp-nav__brand" aria-label="ERP 管理后台">
            <img class="erp-nav__brand-logo" src="@/assets/logo.png" alt="" />
          </router-link>

          <component
            :is="collapse ? 'DArrowRight' : 'DArrowLeft'"
            class="nav-icon fold-unwind"
            @click="handleCollapse"
          />
          <erp-breadcrumb class="hidden-xs-only" />
        </div>
      </el-col>
      <el-col :lg="12" :md="12" :sm="12" :xl="12" :xs="16">
        <div class="right-panel">
          <erp-full-screen @refresh="refreshRoute" />
          <erp-theme class="hidden-xs-only" />
          <Refresh
            :class="{ 'is-pulsing': pulse }"
            title="重载所有路由"
            @click="refreshRoute"
            class="nav-icon"
          />
          <erp-avatar />
        </div>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, computed, onBeforeUnmount } from "vue";
import { Refresh } from "@element-plus/icons-vue";
// ★ 用 Pinia
import { useSettingsStore } from "@/stores/settings";

defineOptions({
  name: "ErpNav",
});

const settingsStore = useSettingsStore();
const pulse = ref(false);
let timeOutID = null;

const collapse = computed(() => settingsStore.collapse);

/** 手机/平板：抽屉菜单开合 */
const toggleMobileMenu = () => {
  settingsStore.toggleMobileMenu();
};

const handleCollapse = () => {
  settingsStore.changeCollapse();
};

const refreshRoute = async () => {
  window.$eventBus.emit("reload-router-view");
  pulse.value = true;
  timeOutID = setTimeout(() => {
    pulse.value = false;
  }, 1000);
};

onBeforeUnmount(() => {
  clearTimeout(timeOutID);
});
</script>

<style lang="scss" scoped>
.nav-container {
  position: relative;
  height: $base-nav-bar-height;
  padding-right: $base-padding;
  padding-left: $base-padding;
  overflow: hidden;
  user-select: none;
  /* ★ 顶栏用液态玻璃：模糊/半透明/描边统一交给 .erp-glass，
   *   这里**不要写 background**（scoped 优先级更高，会把玻璃底色顶掉）。 */

  .left-panel {
    position: relative;
    display: flex;
    align-items: center;
    justify-items: center;
    height: $base-nav-bar-height;
    gap: 8px; /* 折叠按钮与面包屑之间的间距 */
  }

  /*
   * ★ 手机/平板（≤1023）：抽屉菜单按钮
   *   电脑版隐藏（侧边栏常驻，用不到）。
   *   可点范围 44×44 —— 手指点得准。
   */
  .erp-drawer-toggle {
    /* ★ 必须 !important：全局 nav-icons.scss 里 `.nav-icon { display: flex !important }`
     *   会把这个按钮在电脑版也显示出来。 */
    display: none !important;
    align-items: center;
    justify-content: center;
    width: 44px !important;
    height: 44px !important;
    /* ★ flex: 0 0 44px —— 不许被父容器压扁。
     *   左侧栏在 375 宽下只有 ~94px（还要扣掉 el-row 的 15px gutter），
     *   按钮默认 flex-shrink:1 会被挤到只剩图标宽（实测 22×44），
     *   看起来就是「一个小方块贴着 logo」。 */
    flex: 0 0 44px;
    margin: 0 !important;
    padding: 0;
    border-radius: 12px !important;
    cursor: pointer;

    svg {
      width: 20px;
      height: 20px;
      /* 顶栏的 button svg 默认是蓝色底（Element 风格），这里跟其他图标一致 */
      padding: 0 !important;
      border-radius: 0;
      background: transparent !important;
      color: inherit !important;
      fill: currentColor !important;
    }
  }

  /* 抽屉布局的顶栏 logo（电脑版隐藏） */
  .erp-nav__brand {
    display: none;
    align-items: center;
    justify-content: center;
    /* 同上：logo 也要 44×44 的可点范围，而且不许被压扁 */
    flex: 0 0 44px;
    width: 44px;
    height: 44px;
    margin-right: 2px;
    border-radius: 10px;
    text-decoration: none;
  }

  .erp-nav__brand-logo {
    width: 30px;
    height: 30px;
    object-fit: contain;
  }

  @media (max-width: 1023px) {
    .erp-drawer-toggle {
      display: flex !important;
    }

    /* 抽屉模式下不再需要「折叠成窄条」 */
    .fold-unwind {
      display: none !important;
    }

    .erp-nav__brand {
      display: flex;
    }

    /*
     * ★ 面包屑在抽屉布局下藏起来：
     *   ① 它在 375~1023 之间只有一两级，字号很小，按不准；
     *   ② 当前页在标签栏（标签页）里已经写着，重复一遍反而挤；
     *   ③ 完整的面包屑在抽屉里能看到（菜单树就是完整层级）。
     */
    .breadcrumb-container {
      display: none !important;
    }
  }

  .right-panel {
    position: relative;
    display: flex;
    align-content: center;
    align-items: center;
    justify-content: flex-end;
    height: $base-nav-bar-height;
    gap: 4px; /* 适当调整图标间距 */

    .is-pulsing {
      animation: pulse 1s infinite;
    }

    @keyframes pulse {
      0% {
        transform: scale(1);
      }
      50% {
        transform: scale(1.2);
      }
      100% {
        transform: scale(1);
      }
    }
  }

  :deep() {
    svg {
      width: 1.2em;
      height: 1.2em;
      color: rgba(0, 0, 0, 0.7);
      fill: rgba(0, 0, 0, 0.7) !important;
      padding: 6px;
      border-radius: 6px;
      transition: all 0.3s ease;
    }

    svg:hover {
      background: rgba(0, 0, 0, 0.05);
      color: rgba(0, 0, 0, 0.9);
      fill: rgba(0, 0, 0, 0.9) !important;
      transform: scale(1.05);
    }

    button {
      svg {
        margin-right: 0;
        color: rgba(255, 255, 255, 0.9);
        background: rgba(0, 122, 255, 0.8);
        border-color: rgba(0, 122, 255, 0.9);
        cursor: pointer;
        fill: rgba(255, 255, 255, 0.9);

        &:hover {
          background: rgba(0, 122, 255, 0.9);
          border-color: rgba(0, 122, 255, 1);
        }
      }
    }

    .el-badge {
      margin-right: 0;

      /*
       * ★ 全屏按钮外面那层白玻璃方块 —— 去掉。
       *   ① 白色方块压在主题色顶栏上很扎眼（绿荫草场那条绿顶栏上尤其明显），
       *      跟全局「无底图标」的玻璃语言对不上；
       *   ② 横向布局的顶栏本来就没有这层方块 —— 两套布局长得不一样。
       *   用透明底，hover 时才浮起一层极淡的高光。
       */
      .el-button {
        background: transparent;
        border: 1px solid transparent;
        border-radius: 12px;
        backdrop-filter: none;
        -webkit-backdrop-filter: none;
        transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);

        &:hover {
          background: rgba(255, 255, 255, 0.45);
          border-color: rgba(255, 255, 255, 0.6);
          transform: translateY(-1px);
        }
      }
    }
  }
}

// 响应式设计
@media (max-width: 768px) {
  .nav-container {
    padding: 0 12px;
  }
}

/*
 * ★ 手机端（≤767）：顶栏压缩
 *
 *   60px 的顶栏在手机上占掉一屏的 7%，再加标签栏 48px，
 *   两条加起来 108px —— 内容本来就不多，头部反而显得笨重。
 *   这里压到 52px（图标仍是 44px 的可点范围，只是上下留白收紧）。
 *
 * ★ 这段必须写在 .nav-container **外面**：
 *   嵌套在里面会编译成 `.nav-container .nav-container { … }`，
 *   永远匹配不上（这个坑我踩过一次）。
 */
@media (max-width: 767px) {
  .nav-container {
    height: 52px;
    padding-right: 8px;
    padding-left: 8px;

    .left-panel,
    .right-panel {
      height: 52px;
    }

    /*
     * 手机端收紧密度：图标本身已有 44px 热区，之间再叠 gap + nav-icon
     * 的左右 margin 会显得间距过大；这里把按钮间空隙收紧，视觉更紧凑。
     */
    .left-panel {
      gap: 4px;
    }

    .right-panel {
      gap: 2px;

      /* nav-icons.scss 里的 icon 左右 margin 在手机上清零，避免与 gap 叠加 */
      :deep(.nav-icon) {
        margin-left: 0 !important;
        margin-right: 0 !important;
      }

      :deep(.avatar-dropdown-icon) {
        margin-left: 2px !important;
      }

      /* 全屏按钮外面那个角标壳子右移 15px，手机上省掉 */
      :deep(.el-badge) {
        margin-right: 0;
      }
    }
  }
}
</style>
