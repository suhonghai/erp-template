<template>
  <el-dropdown
    @command="handleCommand"
    trigger="click"
    popper-class="erp-avatar-dropdown"
  >
    <div
      class="avatar-container"
      :class="{ 'horizontal-layout': isHorizontalLayout }"
    >
      <div class="avatar-wrapper">
        <!-- ★ ERP 模板改造点：自绘头像，不要用 el-avatar ——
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

    <template #dropdown>
      <el-dropdown-menu class="custom-dropdown">
        <div class="dropdown-header">
          <div class="header-avatar">
            <img v-if="avatar" :src="avatar" alt="用户头像" />
            <span v-else>{{ avatarInitial }}</span>
          </div>
          <div class="header-info">
            <div class="header-username">{{ displayName }}</div>
            <div class="header-email">{{ email }}</div>
          </div>
        </div>

        <el-dropdown-item command="personalCenter" class="dropdown-item">
          <!-- 直接使用图标组件 -->
          <User class="dropdown-icon" />
          <span>个人中心</span>
        </el-dropdown-item>

        <el-divider></el-divider>

        <!-- ★ ERP 模板改造点：删掉了 6 个外链菜单项
             （GitHub / 码云 / Admin Pro / Admin Plus / Shop Vite / 好工作就业参考网）
             —— 那些是原作者的推广链接，ERP 交付物里不该带别人的地址 -->

        <el-dropdown-item command="logout" class="dropdown-item logout-item">
          <!-- 直接使用图标组件 -->
          <SwitchButton class="dropdown-icon" />
          <span>退出登录</span>
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<script setup>
import { computed } from "vue";
import { useRouter, useRoute } from "vue-router";
import { ElMessage } from "element-plus";
import { recordRoute } from "@/config";
// ★ ERP 模板改造点：Vuex → Pinia
import { useUserStore } from "@/stores/user";
import { useSettingsStore } from "@/stores/settings";
import { resetRouter } from "@/router";
import {
  ArrowDown,
  User,
  SwitchButton,
} from "@element-plus/icons-vue";

defineOptions({
  name: "ErpAvatar",
});

const userStore = useUserStore();
const settingsStore = useSettingsStore();
const router = useRouter();
const route = useRoute();

// 计算属性
const avatar = computed(
  () => userStore.avatar || userStore.userInfo?.avatarUrl || ""
);
const username = computed(() => userStore.username);
const displayName = computed(
  () => userStore.userInfo?.displayName || userStore.username || "用户"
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

// 方法
const handleCommand = (command) => {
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
  // ★ ERP 模板改造点：早期版本这里是 "/personalCenter/personalCenter"，
  //   但那个页面在本 fork 里根本不存在（属于 Vue2 版仓库）→ 跳不过去。
  //   改为跳本模板的个人中心页 /profile
  router.push("/profile").catch(() => {
    ElMessage.info("个人中心页面建设中...");
  });
};

const logout = async () => {
  // ★ 顺序很重要：
  //   1) 先**同步**清掉本地登录态 —— 否则路由守卫看到 accessToken 还在，
  //      会把 /login 又弹回首页（用户看到的就是「点了没反应」）；
  //   2) 重置动态路由；
  //   3) ★ 等后端登出接口返回再跳转 —— 后端要靠这个请求清掉 SESSION cookie
  //      （cookie 是 HttpOnly，前端删不掉）。如果先跳转再发请求，
  //      组件卸载会中断请求，cookie 清不掉 → 登录页请求验证码会带失效 cookie → 401。
  //      本地这个请求通常 100ms 内完成，比整页 reload（2 秒+）快得多。
  userStore.resetAccessToken();
  await resetRouter();
  await userStore.logout().catch(() => {
    /* 后端登出失败无所谓，本地登录态已经清了 */
  });
  const target = recordRoute ? `/login?redirect=${route.fullPath}` : "/login";
  await router.push(target);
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
      color: #666;
      opacity: 0.8;
    }
  }

  .avatar-dropdown-icon {
    margin-left: 5px;
    color: #666;
  }
}

/* ★ el-dropdown 的内容被 Element 的 el-scrollbar 包着（.el-scrollbar__wrap
 *   默认 overflow: auto），内容一旦比容器宽就会冒出一条横向滚动条。
 *   这里兜底关掉横向滚动，纵向滚动保留（菜单多时仍可滚）。 */
:global(.erp-avatar-dropdown .el-scrollbar__wrap) {
  overflow-x: hidden !important;
}

.custom-dropdown {
  /* ★ 浮层统一成极光玻璃材质 —— 和页面上的卡片同一套：
   *   之前的实心白 + 品牌色实心头部，在玻璃底子上像贴了两块不同风格的板。 */
  border-radius: 16px;
  box-shadow: var(--erp-glass-card-shadow),
    inset 0 1px 0 var(--erp-glass-card-edge);
  border: 1px solid var(--erp-glass-card-border);
  backdrop-filter: blur(var(--erp-glass-card-blur)) saturate(180%);
  -webkit-backdrop-filter: blur(var(--erp-glass-card-blur)) saturate(180%);
  background: var(--erp-glass-card-bg);
  padding: 0;
  min-width: 220px;
  /* 圆角裁切 + 不让内容把弹窗撑出滚动条 */
  overflow: hidden;
  box-sizing: border-box;

  .dropdown-header {
    display: flex;
    align-items: center;
    padding: 10px 12px;
    /* 头部也走玻璃：比卡片底再透一点，让后面的极光渐变透上来 */
    background: rgba(255, 255, 255, 0.42);
    border-radius: 16px 16px 0 0;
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

  /* ★ ★ el-dropdown-item 的根节点不是 <li>，而是 el-roving-focus-item，
   *     Vue 的 scoped 样式只把 data-v-xxx 打在**组件根元素**上，
   *     中间这层组件 → 最后的 <li class="dropdown-item el-dropdown-menu__item">
   *     上没有 data-v-xxx。
   *     → 之前写的 `.dropdown-item { ... }` 编译成 `.dropdown-item[data-v-xxx]`，
   *        永远匹配不上，是一段**死代码**：真正生效的只有 Element Plus 的
   *        `.el-dropdown-menu__item`（line-height:22px / padding:5px 16px）。
   *     所以这里必须用 :deep() 去掉对 data-v 的要求。
   *
   *     ★ 高亮背景要「铺满整行」的正解不是调 line-height，而是：
   *       背景画在 li 自己的盒子上 → 只要 li 是 block 级、宽度撑满、
   *       min-height 固定，行盒（文字）多高都不影响背景覆盖整个 padding box。
   *       之前那种「只盖住上半截」是行盒与绘制区对不齐造成的观感错觉。 */
  :deep(.dropdown-item) {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    gap: 6px;
    box-sizing: border-box;
    /* 撑满菜单宽度 → 高亮背景左右也铺到头 */
    width: 100%;
    /* 两个菜单项高度一致，且都留出足够的呼吸空间 */
    min-height: 40px;
    /* 1.4 而不是 1：中文在 1em 行盒里会顶到行盒边缘 */
    line-height: 1.4;
    padding: 0 12px;
    transition: background-color 0.2s;

    &:hover,
    &:focus {
      /* 自己画一层高亮：保证背景由 li 自己绘制，铺满整个 padding box */
      background-color: var(--el-color-primary-light-9);
      color: var(--el-color-primary);
    }

    &.logout-item {
      color: #f56c6c;
    }

    /* 退出登录 hover 时保持红色，别被主题色盖掉 */
    &.logout-item:hover,
    &.logout-item:focus {
      color: #f56c6c;
    }
  }

  .el-divider {
    /* divider 上下留 8px 时，中间那段空白会露出弹窗底色，
     * 看起来像凭空多了一个空的输入框。压成一条紧凑的分隔线。
     * ★ width 必须改回 auto —— Element 的 .el-divider--horizontal 是
     *   width: 100%，再叠左右 margin 就会超出容器 24px，
     *   而弹窗外面套着 el-scrollbar，于是直接冒出一条横向滚动条。 */
    margin: 2px 12px !important;
    width: auto !important;
    border-top-color: rgba(38, 51, 84, 0.08) !important;
  }
}

// 响应式设计
@media (max-width: 768px) {
  .avatar-container {
    padding: 6px 8px;

    .user-info {
      display: none;
    }

    .dropdown-icon {
      display: none;
    }
  }

  .custom-dropdown {
    min-width: 200px;
  }
}

// 隐藏下拉菜单箭头
// ★ popper 被 teleport 到 body，scoped 的 :deep() 匹配不到它 → 必须用 :global()
//   且限定在 .erp-avatar-dropdown（popper-class）里，避免影响全站其它 tooltip/popper
:global(.erp-avatar-dropdown .el-popper__arrow),
:global(.erp-avatar-dropdown .popper__arrow) {
  display: none !important;
}
</style>
