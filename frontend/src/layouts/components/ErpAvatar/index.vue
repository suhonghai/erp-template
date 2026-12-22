<template>
  <!--
    ★ 头像弹窗用自写的公共玻璃浮层 src/components/GlassPopover.vue，不用 el-dropdown。
      在 EP 的内部结构上改样式连踩四层坑（容器类名冲突 / scoped 规则提升 /
      el-scrollbar 溢出 / inline style 变量），而且 ElDropdownItem 的根节点不是
      原生元素 → 最后的 <li> 上没有 data-v，scoped 选择器是死代码。
  -->
  <GlassPopover ref="popoverRef" placement="bottom-end" :width="220" :offset="8">
    <template #trigger>
      <div
        class="avatar-container"
        :class="{ 'horizontal-layout': isHorizontalLayout }"
      >
        <div class="avatar-wrapper">
          <!-- ★ 自绘头像，不要用 el-avatar ——
               后端没配头像时 avatarUrl 为空串，<img src=""> 渲染成破图；
               而 el-avatar 无 src 时会画 Element Plus 的默认人形图标（浅色），
               在白色顶栏上几乎看不见（而且顶栏和下拉两处的渲染行为还不一致）。
               这里自己画：主题色底 + 白字，必定清晰。 -->
          <div class="user-avatar">
            <img v-if="avatar" :src="avatar" alt="用户头像" />
            <span v-else>{{ avatarInitial }}</span>
          </div>
        </div>
        <div class="user-info">
          <div class="username">{{ displayName }}</div>
          <div class="user-role">{{ roleText }}</div>
        </div>
        <!-- 直接使用图标组件 -->
        <ArrowDown class="avatar-dropdown-icon" />
      </div>
    </template>

    <!-- 弹窗头部：半透明白玻璃 + 墨色文字 -->
    <div class="popup-header">
      <div class="header-avatar">
        <img v-if="avatar" :src="avatar" alt="用户头像" />
        <span v-else>{{ avatarInitial }}</span>
      </div>
      <div class="header-info">
        <div class="header-username">{{ displayName }}</div>
        <div class="header-email">{{ email }}</div>
      </div>
    </div>

    <!-- 菜单项：图标 + 文字，两个之间一条紧凑分隔线 -->
    <GlassMenuList :items="menuItems" @select="handleCommand" />
  </GlassPopover>
</template>

<script setup>
import { computed, ref } from "vue";
import { useRouter, useRoute } from "vue-router";
import { ElMessage } from "element-plus";
import { recordRoute } from "@/config";
// ★ 用 Pinia
import { useUserStore } from "@/stores/user";
import { useSettingsStore } from "@/stores/settings";
import { resetRouter } from "@/router";
import {
  ArrowDown,
  User,
  SwitchButton,
} from "@element-plus/icons-vue";
import GlassPopover from "@/components/GlassPopover.vue";
import GlassMenuList from "@/components/GlassMenuList.vue";

defineOptions({
  name: "ErpAvatar",
});

const userStore = useUserStore();
const settingsStore = useSettingsStore();
const router = useRouter();
const route = useRoute();

// 浮层实例（选中菜单项后主动收起）
const popoverRef = ref(null);

// 计算属性
const avatar = computed(
  () => userStore.avatar || userStore.userInfo?.avatarUrl || ""
);
const username = computed(() => userStore.username);
// 退出登录等待后端清理 cookie 期间，保留离开前的显示名，避免头像区闪成账号 id /「用户」
const logoutName = ref("");
const displayName = computed(
  () => logoutName.value || userStore.userInfo?.displayName || "用户"
);
const email = computed(
  () => userStore.userInfo?.email || "未绑定邮箱"
);
const roleText = computed(() => {
  const roles = userStore.userInfo?.platformRoles || [];
  return roles.length ? roles.join(" / ") : "未分配角色";
});
// 头像兜底文字：取显示名首字符
const avatarInitial = computed(() => {
  const name = displayName.value;
  return name ? name.slice(0, 1).toUpperCase() : "U";
});
const layout = computed(() => settingsStore.layout);
const isHorizontalLayout = computed(() => layout.value === "horizontal");

// 菜单项（★ 不含任何外链推广项
//   —— ERP 交付物里不该带别人的外部地址）
const menuItems = computed(() => [
  {
    key: "personalCenter",
    label: "个人中心",
    icon: User,
  },
  { type: "divider" },
  {
    key: "logout",
    label: "退出登录",
    icon: SwitchButton,
    danger: true,
  },
]);

// 方法
const handleCommand = (item) => {
  const command = item && item.key;
  // 选中菜单项后收起浮层（自己写的浮层不像 el-dropdown 那样自动收起）
  popoverRef.value?.close();
  switch (command) {
    case "logout":
      logout();
      break;
    case "personalCenter":
      personalCenter();
      break;
  }
};

const personalCenter = () => {
  // ★ 跳本模板的个人中心页 /profile
  //   （仓库里没有 /personalCenter/personalCenter 这个页面）
  router.push("/profile").catch(() => {
    ElMessage.info("个人中心页面建设中...");
  });
};

const logout = async () => {
  // ★ 立即跳登录页，不等后端登出接口：
  //   1) 先同步清掉本地登录态（否则守卫会把 /login 弹回首页）
  //   2) 登出请求并行发出 —— 它是模块级 axios 请求，不会因为组件卸载/SPA 跳转被中断；
  //      后端靠它清掉 HttpOnly 的 SESSION cookie
  //   3) 立刻 router.push("/login")，不再等接口返回（以前等待 + 失败重试会慢 ~1s）
  logoutName.value = displayName.value;
  userStore.resetAccessToken();
  const logoutTask = userStore.logout().catch(() => {
    /* 后端登出失败无所谓，本地登录态已经清了 */
  });
  resetRouter();
  const target = recordRoute ? `/login?redirect=${route.fullPath}` : "/login";
  router.push(target);
  await logoutTask;
};
</script>

<style lang="scss" scoped>
.avatar-container {
  display: flex;
  align-items: center;
  padding: 8px 12px;
  border-radius: 8px;
  cursor: pointer;

  &.horizontal-layout {
    .user-info {
      .username,
      .user-role {
        color: rgba(255, 255, 255, 0.9) !important;
      }
    }

    .avatar-dropdown-icon {
      color: rgba(255, 255, 255, 0.9) !important;
    }
  }

  .avatar-wrapper {
    position: relative;
    margin-right: 12px;

    /* ★ 自绘头像：主题色底 + 白字，任何主题下都清晰 */
    .user-avatar {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 40px;
      height: 40px;
      border-radius: 50%;
      overflow: hidden;
      border: 2px solid rgba(255, 255, 255, 0.3);
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
      /* ★ 主题联动：取 Element 的主色变量 —— 主题系统 applyPrimaryColor()
       *   把它写在 :root 的 inline style 上，所以切主题时这里自动跟着变
       *   （实测：默认 rgb(66, 99, 235) → 绿荫草场 rgb(0, 185, 107)）。
       *   加个过渡，切换主题时圆圈是"化"过去的，不会硬跳一下。 */
      background-color: var(--el-color-primary);
      transition: background-color 0.25s ease;
      color: #fff;
      font-weight: 600;
      font-size: 15px;
      line-height: 1;
      user-select: none;

      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
    }
  }

  .user-info {
    flex: 1;
    min-width: 0;

    .username {
      font-size: 14px;
      font-weight: 600;
      color: #333;
      margin-bottom: 2px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .user-role {
      font-size: 12px;
      /*
       * ★ 不要用 `opacity: 0.8` 压暗次级文字 ——
       *   0.8 的透明度把 #666 冲成了 ~#878b93，
       *   压在浅色玻璃上对比度只有 3.0~3.4:1（12px 小字读着费劲）。
       *   去掉透明度、颜色压深一档（#5a6379 ≈ 5.9:1），
       *   和横向布局的 --erp-top-ink-soft 一个档位。
       */
      color: #5a6379;
    }
  }

  .avatar-dropdown-icon {
    margin-left: 5px;
    color: #666;
  }
}

/*
 * 弹窗头部 —— 走玻璃：比卡片底再透一点，让后面的极光渐变透上来。
 * 浮层外壳（圆角/投影/模糊）在 GlassPopover 里，这里只管头部自己的材质。
 */
.popup-header {
  display: flex;
  align-items: center;
  padding: 12px;
  /* ★ 头部也要比「页面卡片」实一档：浮层可能压在深色卡片上，
   *   0.42 的半透明白会把底色透成灰暗，深墨字跟着发虚。 */
  background: rgba(255, 255, 255, 0.55);
  color: #232a3d;
  /* 头尾一体：不画硬分隔线，用一条极淡的内阴影过渡到菜单区 */
  box-shadow: inset 0 -1px 0 rgba(38, 51, 84, 0.08);

  /* ★ 头像圆圈保留品牌色，作为整块玻璃里唯一的高饱和点缀 */
  .header-avatar {
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 36px;
    height: 36px;
    flex: 0 0 36px;
    border-radius: 50%;
    overflow: hidden;
    border: 2px solid rgba(255, 255, 255, 0.72);
    margin-right: 10px;
    background-color: var(--el-color-primary);
    color: #fff;
    font-weight: 600;
    font-size: 15px;
    line-height: 1;
    user-select: none;

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  }

  .header-info {
    flex: 1;
    min-width: 0;

    .header-username {
      font-size: 14px;
      font-weight: 600;
      line-height: 1.25;
      margin-bottom: 1px;
      color: #232a3d;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .header-email {
      font-size: 12px;
      line-height: 1.3;
      color: #5a6379;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }
}

/*
 * ★ 手机端（≤768px）：顶栏头像圆太大
 *
 *   顶栏行高只有 52px，而头像圆实测 44px（40px 内容 + 2px 描边，
 *   而且 .user-avatar 是 content-box）—— 圆几乎占满整条顶栏，
 *   看着像顶栏被撑成了一条厚带子。
 *
 *   做法：**视觉小、可点区大**
 *     ① .user-avatar 只负责「看得见的那个圆」→ 缩到 34px（≤36px）；
 *     ② 外层 .avatar-container 用 min-height + padding 撑出 44px 的热区，
 *        手指照样按得准，但视觉上不占地方。
 *
 *   ★ 选择器必须**嵌套在 .avatar-container 里面**：
 *     上面的基础规则是 `.avatar-container .avatar-wrapper .user-avatar`，
 *     直接写平级 `.user-avatar` 权重不够，压不住（实测没生效）。
 *   ★ mobile.scss 里有一条**全局**规则
 *     `.avatar-container { padding: 2px 4px !important }`（≤767px），
 *     会把这里的内边距顶掉 —— 所以下面的 padding 必须带 !important。
 *   ★ 别动 .user-avatar 里的 svg/img 尺寸（那是头像图片，不是图标）。
 */
@media (max-width: 768px) {
  .avatar-container {
    /* 热区：44px 高（= 手指下限），padding 只把圆撑到上下留白 */
    box-sizing: border-box;
    min-height: 44px;
    padding: 5px 6px !important;

    .avatar-wrapper {
      margin-right: 6px;

      /* 视觉圆：34px 直径（border-box，含 2px 描边） */
      .user-avatar {
        box-sizing: border-box;
        width: 34px;
        height: 34px;
        font-size: 14px;
      }
    }

    .user-info {
      display: none;
    }
  }
}
</style>
