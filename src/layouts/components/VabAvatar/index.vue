<template>
  <el-dropdown @command="handleCommand" trigger="click">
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

        <!-- ★ ERP 模板改造点：删掉了上游的 6 个外链菜单项
             （GitHub / 码云 / Admin Pro / Admin Plus / Shop Vite / 好工作就业参考网）
             —— 那些是上游作者的推广链接，ERP 交付物里不该带别人的地址 -->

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
  name: "VabAvatar",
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
  // ★ ERP 模板改造点：上游这里是 "/personalCenter/personalCenter"，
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
  //      本地这个请求通常 100ms 内完成，比上游的整页 reload（2 秒+）快得多。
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

.custom-dropdown {
  border-radius: 12px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.2);
  backdrop-filter: blur(10px);
  background: rgba(255, 255, 255, 0.95);
  padding: 0;
  min-width: 220px;

  .dropdown-header {
    display: flex;
    align-items: center;
    padding: 16px;
    border-bottom: 1px solid rgba(0, 0, 0, 0.06);
    background: linear-gradient(135deg, #409EFF 0%, #69C0FF 100%);
    border-radius: 12px 12px 0 0;
    color: white;

    /* ★ dropdown-header 是蓝色渐变底，头像用半透明白底 + 白字 */
    .header-avatar {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 52px;
      height: 52px;
      border-radius: 50%;
      overflow: hidden;
      border: 2px solid rgba(255, 255, 255, 0.35);
      margin-right: 12px;
      background-color: rgba(255, 255, 255, 0.25);
      color: #fff;
      font-weight: 600;
      font-size: 20px;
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

      .header-username {
        font-size: 16px;
        font-weight: 600;
        margin-bottom: 4px;
      }

      .header-email {
        font-size: 12px;
        opacity: 0.8;
      }
    }
  }

  .dropdown-item {
    display: flex;
    align-items: center;
    padding: 6px 12px;
    transition: background-color 0.2s;

    &.logout-item {
      color: #f56c6c;
    }
  }

  .el-divider {
    margin: 8px 0;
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
:deep() .popper__arrow {
  display: none !important;
}
</style>
