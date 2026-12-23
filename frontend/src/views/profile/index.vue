<template>
  <div class="erp-page">
    <el-row :gutter="16">
      <!-- 基本信息 -->
      <el-col :xs="24" :md="10">
        <el-card shadow="never" class="erp-page__card">
          <template #header>
            <span class="erp-page__card-title">基本信息</span>
          </template>

          <div class="profile-head">
            <el-avatar :size="64" :src="avatar || undefined" class="profile-avatar">
              {{ avatarInitial }}
            </el-avatar>
            <div class="profile-head__info">
              <div class="profile-head__name">{{ displayName }}</div>
              <div class="profile-head__sub">{{ roleText }}</div>
            </div>
          </div>

          <el-descriptions :column="1" border class="profile-desc">
            <el-descriptions-item label="账号">
              {{ userStore.username || "-" }}
            </el-descriptions-item>
            <el-descriptions-item label="显示名">
              {{ displayName }}
            </el-descriptions-item>
            <el-descriptions-item label="邮箱">
              {{ email }}
            </el-descriptions-item>
            <el-descriptions-item label="角色">
              {{ roleText }}
            </el-descriptions-item>
            <el-descriptions-item label="登录方式">
              {{ oauthProvider }}
            </el-descriptions-item>
          </el-descriptions>
        </el-card>
      </el-col>

      <!-- 修改密码 -->
      <el-col :xs="24" :md="14">
        <el-card shadow="never" class="erp-page__card">
          <template #header>
            <span class="erp-page__card-title">修改密码</span>
          </template>

          <el-alert
            title="修改成功后需要重新登录"
            type="info"
            :closable="false"
            show-icon
            class="profile-alert"
          />

          <el-form
            ref="formRef"
            :model="form"
            :rules="rules"
            :label-width="isPhone ? 'auto' : '100px'"
            :label-position="isPhone ? 'top' : 'right'"
            class="profile-form"
          >
            <el-form-item label="当前密码" prop="currentPassword">
              <el-input
                v-model="form.currentPassword"
                type="password"
                show-password
                placeholder="请输入当前密码"
              />
            </el-form-item>
            <el-form-item label="新密码" prop="newPassword">
              <el-input
                v-model="form.newPassword"
                type="password"
                show-password
                placeholder="请输入新密码"
              />
            </el-form-item>
            <el-form-item label="确认新密码" prop="confirmPassword">
              <el-input
                v-model="form.confirmPassword"
                type="password"
                show-password
                placeholder="请再次输入新密码"
              />
            </el-form-item>
            <el-form-item class="profile-actions">
              <el-button
                type="primary"
                :loading="submitting"
                @click="handleSubmit"
              >
                提交修改
              </el-button>
              <el-button @click="resetForm">重置</el-button>
            </el-form-item>
          </el-form>
        </el-card>
      </el-col>
    </el-row>

    <!-- 我的权限 -->
    <el-card shadow="never" class="erp-page__card">
      <template #header>
        <span class="erp-page__card-title">我的权限</span>
      </template>

      <el-descriptions :column="1" border>
        <el-descriptions-item label="平台角色">
          <el-tag
            v-for="role in roles"
            :key="role"
            size="small"
            class="perm-tag"
          >
            {{ role }}
          </el-tag>
          <span v-if="!roles.length">-</span>
        </el-descriptions-item>
        <el-descriptions-item label="权限码">
          <div v-if="permissionCodes.length" class="perm-list">
            <el-tag
              v-for="code in permissionCodes"
              :key="code"
              size="small"
              type="info"
              class="perm-tag"
            >
              {{ code }}
            </el-tag>
          </div>
          <span v-else>
            当前角色未分配任何权限码，可在「系统管理 → 角色权限」里分配
          </span>
        </el-descriptions-item>
      </el-descriptions>

      <p class="perm-note">
        页面能否访问由路由的 <code>meta.permissions</code> 决定；按钮是否显示由
        <code>v-permissions</code> 决定 —— 两者读的都是上面这组权限码。
      </p>
    </el-card>
  </div>
</template>

<script setup lang="ts">
/**
 * ★ 个人中心 —— 基本信息 + 修改密码
 */
import { computed, reactive, ref } from "vue";
import { useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import { useUserStore } from "@/stores/user";
import { changePassword } from "@/api/profile";
import { useViewport } from "@/components/erp/useViewport";

/*
 * ★ 组件名 = keep-alive 缓存名单的依据。
 *   必须与 src/utils/keepAlive.ts 的 COMPONENT_NAMES 保持一致
 *   （一致性由 src/utils/keepAlive.test.ts 守住）。
 *   注意：这里改的是**组件名**，与路由名（router/index.js 里的 "Profile"）无关。
 */
defineOptions({
  name: "ProfileIndex",
});

const router = useRouter();
const userStore = useUserStore();
// ★ 这里**不再**在 onMounted 里单独调 userStore.getUserInfo()：
//   /profile 是异步路由，路由守卫（config/permission.ts）放行前一定会先调
//   getUserInfo()，把 userInfo / permissions 都写进 store。
//   页面再调一次就是重复请求 —— 会话过期时还会多弹一条提示。

/* ★ 窄屏时表单标签收窄，否则「当前密码」这类标签会把输入框挤到没法用 */
const { isPhone } = useViewport();

/* ---------------------------------------------------------------- 用户信息 */
const displayName = computed(
  () => userStore.userInfo?.displayName || userStore.username || "用户"
);
const email = computed(() => userStore.userInfo?.email || "未绑定邮箱");
const avatar = computed(
  () => userStore.avatar || userStore.userInfo?.avatarUrl || ""
);
const roleText = computed(() => {
  const roles = userStore.userInfo?.platformRoles || [];
  return roles.length ? roles.join(" / ") : "未分配角色";
});
const roles = computed(() => userStore.userInfo?.platformRoles || []);
/** 后端 RBAC 下发的权限码（/auth/me 的 permissions 字段） */
const permissionCodes = computed(() => userStore.permissionCodes || []);
const oauthProvider = computed(
  () => userStore.userInfo?.oauthProvider || "local"
);
const avatarInitial = computed(() => {
  const name = displayName.value;
  return name ? name.slice(0, 1).toUpperCase() : "U";
});

/* ---------------------------------------------------------------- 修改密码 */
const formRef = ref<any>();
const submitting = ref<boolean>(false);
const form = reactive<any>({
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
});

const validateConfirm = (_rule: any, value: string, callback: any) => {
  if (!value) {
    callback(new Error("请再次输入新密码"));
  } else if (value !== form.newPassword) {
    callback(new Error("两次输入的新密码不一致"));
  } else {
    callback();
  }
};

const rules = {
  currentPassword: [
    { required: true, message: "请输入当前密码", trigger: "blur" },
  ],
  newPassword: [
    { required: true, message: "请输入新密码", trigger: "blur" },
    { min: 8, message: "密码长度不能少于 8 位", trigger: "blur" },
  ],
  confirmPassword: [
    { required: true, message: "请再次输入新密码", trigger: "blur" },
    { validator: validateConfirm, trigger: "blur" },
  ],
};

const resetForm = () => {
  form.currentPassword = "";
  form.newPassword = "";
  form.confirmPassword = "";
  if (formRef.value) formRef.value.clearValidate();
};

const handleSubmit = async () => {
  if (!formRef.value) return;
  await formRef.value.validate();
  submitting.value = true;
  try {
    await changePassword({
      currentPassword: form.currentPassword,
      newPassword: form.newPassword,
    });
    ElMessage.success("密码修改成功，请重新登录");
    resetForm();
    // 密码已改，旧会话失效，跳回登录页
    setTimeout(() => {
      router.push("/login").catch(() => {
        location.reload();
      });
    }, 800);
  } catch (error) {
    // 错误提示已由 request 拦截器统一处理
  } finally {
    submitting.value = false;
  }
};
</script>

<style lang="scss" scoped>
.erp-page {
  padding: $base-page-padding;

  &__card {
    margin-bottom: $base-page-padding;
  }

  /* ★ 窄屏：收窄内外边距，避免描述表格被撑出横向滚动 */
  @media screen and (max-width: 768px) {
    padding: 10px;

    :deep(.el-card__body) {
      padding: 12px;
    }

    :deep(.el-descriptions__label) {
      width: 88px;
    }
  }

  &__card-title {
    font-weight: 600;
    font-size: 16px;
  }
}

.profile-head {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 20px;

  &__avatar {
    background-color: var(--el-fill-color-light);
    font-size: 24px;
    font-weight: 600;
  }

  &__info {
    min-width: 0;
  }

  &__name {
    font-size: 18px;
    font-weight: 600;
    color: $base-font-color;
  }

  &__sub {
    margin-top: 4px;
    font-size: 13px;
    color: #909399;
  }
}

.profile-desc {
  margin-top: 8px;
}

/*
 * ★ 描述表格的 label 列不许折行
 *   同首页：中文 label 可以在任意字之间断行，浏览器会把 label 列
 *   压到「一个字」宽（「显示名」→「显示 / 名」）。
 */
.erp-page :deep(.el-descriptions__label) {
  white-space: nowrap;
}

.profile-alert {
  margin-bottom: 16px;
}

.profile-form {
  max-width: 520px;
}

.perm-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.perm-tag + .perm-tag {
  margin-left: 6px;
}

.perm-list .perm-tag + .perm-tag {
  margin-left: 0;
}

.perm-note {
  margin: 12px 0 0;
  font-size: 12px;
  line-height: 1.7;
  color: var(--el-text-color-secondary);

  code {
    padding: 1px 5px;
    border-radius: 3px;
    background: var(--el-fill-color-light);
  }
}

/* ============================================================
 * ★ 手机适配（≤767px）
 *   电脑版一行没动。手机上：两栏上下排、表单单列标签在上、
 *   保存/取消按钮占满整行。
 * ============================================================ */
@media (max-width: 767px) {
  .erp-page {
    /* 左右留白 16px（≤768 那档是 10px，手机上再留一点） */
    padding: 16px;

    &__card {
      margin-bottom: 16px;
    }

    &__card-title {
      font-size: 18px;
    }
  }

  /*
   * ★ 手机端表单用单列、标签放到输入框上面
   *   label-width 在手机上失效（宽度写死会把输入框挤到没法用）。
   *   el-form-item 本身是 flex 容器，光把 label 设成 block 不会换行，
   *   所以 item 也要设成 block —— 否则标签还留在输入框左边。
   */
  .profile-form :deep(.el-form-item) {
    display: block;
    margin-bottom: 18px;
  }

  .profile-form :deep(.el-form-item__label) {
    display: block;
    width: auto !important;
    height: auto;
    margin-bottom: 6px;
    padding-right: 0;
    text-align: left;
    line-height: 1.4;
  }

  .profile-form :deep(.el-form-item__content) {
    margin-left: 0 !important;
  }

  /* 输入框：字号 16px、高度 ≥44（iPhone 点输入框会自动放大整页） */
  .profile-form :deep(.el-input__inner) {
    font-size: 16px;
    min-height: 44px;
  }

  /* 头像卡置顶：头像大一点，名字和角色一行行排 */
  .profile-head {
    gap: 12px;
    margin-bottom: 16px;

    &__name {
      font-size: 17px;
    }

    &__sub {
      font-size: 12px;
    }
  }

  /* 描述表格：label 别太宽，给值留地方 */
  .erp-page :deep(.el-descriptions__body) {
    table-layout: fixed;
  }

  .erp-page :deep(.el-descriptions__label) {
    width: 76px;
  }

  .erp-page :deep(.el-descriptions__content) {
    word-break: break-word;
  }

  /* 保存 / 取消：手机上各占一整行，高 ≥44 */
  .profile-actions :deep(.el-form-item__content) {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .profile-actions :deep(.el-button) {
    width: 100%;
    height: 44px;
    margin-left: 0;
  }

  /* 权限码标签行：手机上让标签换行排列，别挤成一条 */
  .perm-tag + .perm-tag {
    margin-left: 0;
  }
}
</style>
