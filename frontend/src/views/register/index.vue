<template>
  <div class="register-container">
    <div class="register-box">
      <div class="register-form-container">
        <div class="logo-container">
          <h2 class="welcome-text">创建账号</h2>
          <h3 class="system-title">加入我们的平台</h3>
        </div>

        <el-form
          ref="registerForm"
          class="register-form"
          :model="form"
          :rules="registerRules"
        >
          <el-form-item prop="username">
            <el-input
              v-model.trim="form.username"
              v-focus
              placeholder="请输入用户名"
              type="text"
            >
              <template #prefix>
                <el-icon><User /></el-icon>
              </template>
            </el-input>
          </el-form-item>

          <el-form-item prop="email">
            <el-input
              v-model.trim="form.email"
              placeholder="请输入邮箱"
              type="text"
            >
              <template #prefix>
                <el-icon><Message /></el-icon>
              </template>
            </el-input>
          </el-form-item>

          <el-form-item prop="password">
            <el-input
              v-model.trim="form.password"
              placeholder="设置密码"
              type="password"
            >
              <template #prefix>
                <el-icon><Lock /></el-icon>
              </template>
            </el-input>
          </el-form-item>

          <div class="agreement">
            <el-checkbox v-model="agreeTerms">我已阅读并同意</el-checkbox>
            <a href="javascript:;" class="terms-link">服务条款和隐私政策</a>
          </div>

          <el-button
            class="register-btn"
            type="primary"
            :disabled="!agreeTerms"
            @click.native.prevent="handleReister"
          >
            立即注册
          </el-button>

          <div class="login-link">
            <span>已有账号?</span>
            <router-link to="/login" class="back-to-login">
              返回登录
            </router-link>
          </div>
        </el-form>
      </div>

      <div class="register-image">
        <div class="overlay">
          <h2 class="slogan">开启您的管理之旅</h2>
          <p class="description">注册账号，体验全新的管理系统</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref, toRefs } from "vue";
import { isPassword } from "@/utils/validate";
import { register } from "@/api/user";
import { ElMessage } from "element-plus";
import { User, Message, Lock } from "@element-plus/icons-vue";
import { useRouter } from "vue-router";

// 聚焦指令
const vFocus = {
  mounted: (el) => el.querySelector("input").focus(),
};

// 响应式状态
const state = reactive({
  form: {},
  registerRules: {
    username: [
      { required: true, trigger: "blur", message: "请输入用户名" },
      { max: 20, trigger: "blur", message: "最多不能超过20个字" },
      {
        validator: (rule, value, callback) => {
          if (value === "") {
            callback(new Error("用户名不能为空"));
          } else {
            callback();
          }
        },
        trigger: "blur",
      },
    ],
    // ★ ERP 模板改造点：后端注册接口要求 username / password / email，
    // 早期的手机号+验证码流程在本后端不存在，这里换成邮箱
    email: [
      { required: true, trigger: "blur", message: "请输入邮箱" },
      {
        validator: (rule, value, callback) => {
          if (!/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(value)) {
            callback(new Error("请输入正确的邮箱"));
          } else {
            callback();
          }
        },
        trigger: "blur",
      },
    ],
    password: [
      { required: true, trigger: "blur", message: "请输入密码" },
      {
        validator: (rule, value, callback) => {
          // ★ 规则与后端 PasswordPolicyValidator 一致：≥8 位 + ≥3 种字符类型
          if (!value || value.length < 8) {
            callback(new Error("密码至少需要 8 位"));
          } else if (!isPassword(value)) {
            callback(new Error("密码需包含数字、大小写字母、符号中的至少 3 种"));
          } else {
            callback();
          }
        },
        trigger: "blur",
      },
    ],
  },
});

const registerForm = ref(null);
const agreeTerms = ref(false);
const router = useRouter();

// 处理注册
const handleReister = () => {
  registerForm.value?.validate(async (valid) => {
    if (valid) {
      const param = {
        username: state.form.username,
        password: state.form.password,
        email: state.form.email,
      };
      try {
        const { msg } = await register(param);
        ElMessage.success(msg || "注册成功");
        // 注册成功后跳转到登录页
        setTimeout(() => {
          router.push("/login");
        }, 1500);
      } catch (error) {
        ElMessage.error(error.message || "注册失败");
      }
    }
  });
};

// 暴露响应式变量
const { form, registerRules } = toRefs(state);
</script>

<style lang="scss" scoped>
.register-container {
  min-height: 100vh;
  width: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
  box-sizing: border-box;
  background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
}

.register-box {
  width: 80%;
  max-width: 1000px;
  /* ★ 用 min() 限高：矮屏下 700px 固定高度会把内容顶出视口 */
  height: min(700px, 92vh);
  border-radius: 16px;
  overflow: hidden;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.1);
  display: flex;
  background-color: #fff;
}

.register-form-container {
  width: 50%;
  padding: 50px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
}

.logo-container {
  margin-bottom: 30px;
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

.register-form {
  flex: 1;

  .el-form-item {
    margin-bottom: 20px;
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
}

.verification-code-item {
  position: relative;

  .verification-code-btn {
    position: absolute;
    right: 1px;
    top: 5px;
    width: 120px;
    height: 40px;
    z-index: 1;
    font-size: 14px;
    border-radius: 0 4px 4px 0;
  }

  :deep(.el-input__wrapper) {
    padding-right: 130px;
  }
}

.agreement {
  display: flex;
  align-items: center;
  margin-bottom: 20px;
  font-size: 14px;

  .terms-link {
    color: var(--el-color-primary);
    text-decoration: none;
    margin-left: 5px;

    &:hover {
      text-decoration: underline;
    }
  }
}

.register-btn {
  width: 100%;
  height: 50px;
  border-radius: 25px;
  font-size: 16px;
  font-weight: 500;
  letter-spacing: 1px;
  background: linear-gradient(90deg, var(--el-color-primary) 0%, var(--el-color-primary-light-2) 100%);
  border: none;

  &:hover {
    background: linear-gradient(90deg, var(--el-color-primary-light-2) 0%, var(--el-color-primary) 100%);
  }

  &:disabled {
    background: #a0cfff;
  }
}

.login-link {
  margin-top: 20px;
  text-align: center;
  font-size: 14px;
  color: #606266;

  .back-to-login {
    color: var(--el-color-primary);
    text-decoration: none;
    margin-left: 5px;

    &:hover {
      text-decoration: underline;
    }
  }
}

.register-image {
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
//
// ★ 与登录页保持一致的三档策略：
//   > 992px —— 左表单 + 右插图；
//   ≤ 992px —— 上下堆叠，表单限宽居中；
//   ≤ 576px —— 插图整块隐藏，表单占满整屏。
@media screen and (max-width: 992px) {
  .register-container {
    min-height: 100vh;
    height: auto;
    padding: 24px 0;
    box-sizing: border-box;
  }

  .register-box {
    width: 100%;
    max-width: 100%;
    flex-direction: column;
    height: auto;
    max-height: none;
    overflow-y: visible;
    box-sizing: border-box;
  }

  .register-form-container,
  .register-image {
    width: 100%;
    // ★ 必须 border-box：原来 width:100% + padding:50px 是 content-box，
    //   实际宽度 = 100% + 100px，多出来的部分被 overflow:hidden 裁掉。
    box-sizing: border-box;
  }

  .register-form-container {
    padding: 40px 32px;
  }

  .register-form {
    width: 100%;
    max-width: 420px;
    margin: 0 auto;
  }

  .register-image {
    height: 180px;
    order: -1;
    flex: 0 0 auto;
  }
}

@media screen and (max-width: 576px) {
  .register-container {
    padding: 0;
    min-height: 100vh;
    background: #fff;
    align-items: flex-start;
  }

  .register-box {
    width: 100%;
    max-width: 100%;
    height: auto;
    min-height: 100vh;
    border-radius: 0;
    box-shadow: none;
  }

  // ★ 手机端隐藏插图：抢地方且挤得表单要滚动
  .register-image {
    display: none;
  }

  .register-form-container {
    padding: 32px 20px 24px;
    width: 100%;
    box-sizing: border-box;
  }

  .register-form {
    max-width: 100%;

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

  .logo-container {
    margin-bottom: 20px;

    .welcome-text {
      font-size: 24px;
    }

    .system-title {
      font-size: 16px;
    }
  }

  .verification-code-item {
    .verification-code-btn {
      width: 100px;
      font-size: 12px;
    }

    :deep(.el-input__wrapper) {
      padding-right: 110px;
    }
  }

  .register-btn {
    height: 45px;
    font-size: 15px;
  }

  .agreement {
    font-size: 12px;
  }
}

// 添加额外的小屏幕适配
@media screen and (max-width: 375px) {
  .register-form-container {
    padding: 15px 10px;
  }

  .verification-code-item {
    .verification-code-btn {
      width: 90px;
      font-size: 11px;
    }

    :deep(.el-input__wrapper) {
      padding-right: 100px;
    }
  }
}
</style>
