<template>
  <div class="login-container">
    <div class="login-box">
      <div class="login-form-container">
        <div class="logo-container">
          <h2 class="welcome-text">欢迎回来</h2>
          <h3 class="system-title">{{ title }}</h3>
        </div>

        <el-form
          ref="loginForm"
          :model="form"
          :rules="rules"
          class="login-form"
        >
          <el-form-item prop="username">
            <el-input
              v-model="form.username"
              placeholder="请输入用户名"
              tabindex="1"
              type="text"
            >
              <template #prefix>
                <el-icon><User /></el-icon>
              </template>
            </el-input>
          </el-form-item>

          <el-form-item prop="password">
            <el-input
              :key="passwordType"
              ref="password"
              v-model="form.password"
              :type="passwordType"
              tabindex="2"
              placeholder="请输入密码"
              @keyup.enter="handleLogin"
            >
              <template #prefix>
                <el-icon><Lock /></el-icon>
              </template>
            </el-input>
            <span class="show-pwd" @click="showPwd">
              <el-icon v-if="passwordType === 'password'">
                <Hide />
              </el-icon>
              <el-icon v-else>
                <View />
              </el-icon>
            </span>
          </el-form-item>

          <!-- ★ 图形验证码（上游 fork 下来就没有，这里补上） -->
          <el-form-item prop="captcha" class="captcha-item">
            <el-input
              v-model="form.captcha"
              placeholder="请输入验证码"
              tabindex="3"
              class="captcha-input"
              @keyup.enter="handleLogin"
            >
              <template #prefix>
                <el-icon><Key /></el-icon>
              </template>
            </el-input>
            <img
              v-if="captchaImage"
              :src="captchaImage"
              class="captcha-image"
              alt="点击刷新验证码"
              title="点击刷新"
              @click="refreshCaptcha"
            />
            <el-button
              v-else
              class="captcha-image captcha-image--placeholder"
              :loading="captchaLoading"
              @click="refreshCaptcha"
            >
              获取
            </el-button>
          </el-form-item>

          <div class="form-actions">
            <el-checkbox v-model="rememberMe">记住我</el-checkbox>
            <a href="javascript:;" class="forgot-password">忘记密码?</a>
          </div>

          <el-button
            :loading="loading"
            type="primary"
            class="login-button"
            @click.prevent="handleLogin"
          >
            登录
          </el-button>

          <div class="register-link">
            <span>还没有账号?</span>
            <router-link to="/register" class="create-account">
              立即注册
            </router-link>
          </div>
        </el-form>
      </div>

      <div class="login-image">
        <div class="overlay">
          <h2 class="slogan">统一 · 高效 · 安全</h2>
          <p class="description">企业资源管理系统</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref, toRefs, onMounted, computed, nextTick } from "vue";
import { useRouter } from "vue-router";
// ★ ERP 模板改造点：Vuex → Pinia
import { useUserStore } from "@/stores/user";
import { title } from "@/config";
import { isPassword } from "@/utils/validate";
import { ElMessage } from "element-plus";
import { Hide, View, User, Lock, Key } from "@element-plus/icons-vue";
import { getCaptcha } from "@/api/user";

// 创建路由实例
const router = useRouter();
const userStore = useUserStore();

// 响应式状态
const state = reactive({
  form: {
    // ★ 刻意**不预填**用户名和密码。
    //   原来这里预填的是 admin / LocalDev@12345 —— 那是 local profile 的
    //   开发凭证，生产环境（docker profile）根本不跑 LocalDevDataInitializer，
    //   预填的是一个**无效且误导**的密码，还等于把开发凭证摆在了页面上。
    //   管理员账号与密码在 deploy/.env 里，用户从那里抄。
    username: "",
    password: "",
    captcha: "",
  },
  rules: {
    username: [{ required: true, trigger: "blur", message: "请输入用户名" }],
    password: [
      { required: true, trigger: "blur", message: "请输入密码" },
      {
        validator: (rule, value, callback) => {
          if (!isPassword(value)) {
            callback(new Error("密码至少 8 位，且需包含 3 种字符类型"));
          } else {
            callback();
          }
        },
        trigger: "blur",
      },
    ],
    captcha: [{ required: true, trigger: "blur", message: "请输入验证码" }],
  },
  loading: false,
  passwordType: "password",
  redirect: undefined,
});

/* ------------------------------------------------ 图形验证码 */
// ★ 注意：本文件的 <script setup> 没有 lang="ts"，所以这里不能用 TS 泛型
//   （ref<string>("") 会被 esbuild 当 JS 解析成比较表达式，直接报 "string is not defined"）
const captchaImage = ref("");
const captchaId = ref("");
const captchaLoading = ref(false);

/** 拉取一张新验证码；失败不阻塞登录（后端对缺省验证码是放行的） */
const refreshCaptcha = async () => {
  captchaLoading.value = true;
  try {
    const res = await getCaptcha();
    const data = (res && res.data) || {};
    captchaId.value = data.captchaId || "";
    const image = data.image || "";
    captchaImage.value = image.startsWith("data:")
      ? image
      : image
        ? `data:image/${data.imageType || "png"};base64,${image}`
        : "";
    state.form.captcha = "";
  } catch (error) {
    captchaImage.value = "";
    captchaId.value = "";
  } finally {
    captchaLoading.value = false;
  }
};

// 使用refs获取表单DOM引用
const loginForm = ref(null);
const password = ref(null);
const rememberMe = ref(false);

// 计算属性
const otherQuery = computed(() => {
  return Object.keys(router.currentRoute.value.query).reduce((acc, cur) => {
    if (cur !== "redirect") {
      acc[cur] = router.currentRoute.value.query[cur];
    }
    return acc;
  }, {});
});

// 显示/隐藏密码
const showPwd = () => {
  state.passwordType = state.passwordType === "password" ? "" : "password";
  // 等待DOM更新后聚焦
  nextTick(() => {
    password.value?.focus();
  });
};

// 处理登录
const handleLogin = () => {
  loginForm.value?.validate(async (valid) => {
    if (valid) {
      if (!isPassword(state.form.password)) {
        ElMessage.error("密码至少 8 位，且需包含 3 种字符类型");
        return;
      }

      state.loading = true;
      try {
        // 调用 Pinia 的 login action
        // ★ 带上验证码（captchaId + captcha）；后端对缺省验证码是放行的，
        //   所以拿不到验证码图片时不会阻塞登录
        await userStore.login({
          username: state.form.username,
          password: state.form.password,
          captcha: state.form.captcha,
          captchaId: captchaId.value,
        });

        // 登录成功后，让导航守卫处理路由跳转
        // 不需要手动获取用户信息和添加路由，导航守卫会处理
        const { query } = router.currentRoute.value;
        const targetPath = query.redirect || "/";

        // 跳转到目标页面
        router.replace({
          path: targetPath,
          query: otherQuery.value,
        });

        // 不再手动处理后续逻辑，让导航守卫处理
      } catch (error) {
        // 失败提示由 request 拦截器统一弹出（用后端返回的 msg，更友好），这里只做收尾
        console.error("登录失败:", error);
        state.loading = false;
        // ★ 验证码是一次性的，登录失败后必须换一张
        refreshCaptcha();
      }
    }
  });
};

// 生命周期钩子
onMounted(() => {
  if (router.currentRoute.value.query.redirect) {
    state.redirect = router.currentRoute.value.query.redirect;
  }
  // 进入登录页就拉一张验证码
  refreshCaptcha();
});

// 暴露给模板的变量
const { form, rules, loading, passwordType, redirect } = toRefs(state);
</script>

<style lang="scss" scoped>
.login-container {
  height: 100vh;
  width: 100vw;
  display: flex;
  justify-content: center;
  align-items: center;
  background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
}

.login-box {
  width: 80%;
  max-width: 1000px;
  height: 700px;
  border-radius: 16px;
  overflow: hidden;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.1);
  display: flex;
  background-color: #fff;
}

.login-form-container {
  width: 50%;
  padding: 50px;
  display: flex;
  flex-direction: column;
}

.logo-container {
  margin-bottom: 40px;
  text-align: center;

  .welcome-text {
    font-size: 28px;
    color: #333;
    margin-bottom: 10px;
    font-weight: 600;
  }

  .system-title {
    font-size: 18px;
    color: #666;
    font-weight: 400;
  }
}

.login-form {
  flex: 1;

  .el-form-item {
    margin-bottom: 24px;
  }

  .el-input {
    height: 50px;

    :deep(.el-input__wrapper) {
      padding-left: 15px;
      box-shadow: 0 0 0 1px #dcdfe6 inset;
    }

    :deep(.el-input__prefix) {
      color: #909399;
      font-size: 18px;
    }
  }

  .show-pwd {
    position: absolute;
    right: 15px;
    top: 14px;
    font-size: 16px;
    color: #889aa4;
    cursor: pointer;
    user-select: none;
  }
}

.form-actions {
  display: flex;
  justify-content: space-between;
  margin-bottom: 20px;

  .forgot-password {
    color: #409eff;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }
}

.login-button {
  width: 100%;
  height: 50px;
  border-radius: 25px;
  font-size: 16px;
  font-weight: 500;
  letter-spacing: 1px;
  background: linear-gradient(90deg, #409eff 0%, #007aff 100%);
  border: none;
  margin-top: 10px;

  &:hover {
    background: linear-gradient(90deg, #007aff 0%, #409eff 100%);
  }
}

.register-link {
  margin-top: 20px;
  text-align: center;
  font-size: 14px;
  color: #606266;

  .create-account {
    color: #409eff;
    text-decoration: none;
    margin-left: 5px;

    &:hover {
      text-decoration: underline;
    }
  }
}

.login-image {
  width: 50%;
  position: relative;
  background: url("~@/assets/login_images/background.jpg") center center
    no-repeat;
  background-size: cover;

  .overlay {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.4);
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    padding: 40px;

    .slogan {
      color: #fff;
      font-size: 32px;
      font-weight: 600;
      margin-bottom: 20px;
      text-align: center;
    }

    .description {
      color: rgba(255, 255, 255, 0.9);
      font-size: 16px;
      text-align: center;
    }
  }
}

// 响应式设计
@media screen and (max-width: 992px) {
  .login-box {
    width: 100%;
    max-width: 100%;
    flex-direction: column;
    height: auto;
    max-height: 90vh;
    overflow-y: auto;
  }

  .login-form-container,
  .login-image {
    width: 100%;
  }

  .login-image {
    height: 200px;
    order: -1;
  }
}

@media screen and (max-width: 576px) {
  .login-container {
    padding: 0;
    height: 100%;
    background: #fff;
  }

  .login-box {
    width: 100%;
    max-width: 100%;
    height: 100%;
    border-radius: 0;
    box-shadow: none;
  }

  .login-form-container {
    padding: 20px;
    width: 100%;
    box-sizing: border-box;
  }

  .logo-container {
    margin-bottom: 20px;

    .welcome-text {
      font-size: 24px;
    }

    .system-title {
      font-size: 16px;
    }
  }

  .login-form {
    .el-form-item {
      margin-bottom: 15px;
      width: 100%;
    }

    :deep(.el-input) {
      width: 100%;

      .el-input__wrapper {
        width: 100%;
        box-sizing: border-box;
      }
    }
  }

  .login-button {
    height: 45px;
    font-size: 15px;
    width: 100%;
  }

  .form-actions {
    flex-direction: column;
    align-items: flex-start;
    width: 100%;

    .forgot-password {
      margin-top: 8px;
    }
  }
}

// ★ 图形验证码：输入框 + 可点击刷新的图片（同一行）
//
// ★ 这段样式必须放在 media query **外面** —— 写在响应式块里的话，
//   宽屏（> 992px）根本不生效，验证码图片就会掉到输入框下面换行。
//   （踩过一次：写在 `@media (max-width: 992px)` 里，宽屏完全没效果。）
.captcha-item {
  :deep(.el-form-item__content) {
    // ★ 类名是 `el-form-item__content`（Element Plus 的前缀是 el-），
    //   写成 `.captcha-item__content` 匹配不到任何元素，flex 布局压根不会生效
    display: flex;
    align-items: center;
    gap: 10px;
  }

  // ★ 用 `.el-input` 精确覆盖而不是 `.captcha-input`：
  //   上面 `.login-form :deep(.el-input) { width: 100% }` 的特异性更高，
  //   只写 `.captcha-input` 压不住，宽度还是 100% 会把图片挤下去
  :deep(.el-input) {
    // ★ 这里用 flex 自适应（而不是写 flex-wrap: nowrap）——
    //   输入框会自动收缩、内容永远不溢出容器，所以无论多窄的窗口
    //   输入框和验证码图片都保持同一行；用 nowrap 反而会在极窄时溢出。
    flex: 1 1 auto;
    min-width: 0;
    width: auto;
  }
}

.captcha-image {
  width: 110px;
  height: 40px;
  flex: 0 0 110px;
  border-radius: 4px;
  border: 1px solid #dcdfe6;
  background-color: #f5f7fa;
  cursor: pointer;
  object-fit: cover;

  &--placeholder {
    font-size: 13px;
    color: #909399;
  }
}

// 添加额外的小屏幕适配
@media screen and (max-width: 375px) {
  .login-form-container {
    padding: 15px 10px;
  }

  .login-image {
    height: 150px;
  }
}
</style>
