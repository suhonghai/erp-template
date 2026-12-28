<template>
  <!-- ★ 虹彩丝绸背景铺满整个注册页（与登录页同一套动效）；表单浮在其上 -->
  <div ref="silkHost" class="register-container">
    <!-- ★ 一张流体画布铺满整卡，左右两栏共用（比两个 WebGL 实例省一半开销） -->
    <div ref="fluidHost" class="register-box">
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
              v-model="form.password"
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
            :loading="submitting"
            :disabled="!agreeTerms || submitting"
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

      <!-- 右侧：文案浮在整卡流体之上 -->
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
import {
  reactive,
  ref,
  toRefs,
  onMounted,
  onBeforeUnmount,
} from "vue";
import { isPassword } from "@/utils/validate";
import { register } from "@/api/user";
import { useUserStore } from "@/stores/user";
import { getLoginFailure, clearLoginFailure } from "@/utils/request";
import { ElMessage } from "element-plus";
import { User, Message, Lock } from "@element-plus/icons-vue";
import { useRouter } from "vue-router";
// ★ 与登录页共用同一套动效：全屏虹彩丝绸 + 右侧液态流体
import { mountIridescentSilk } from "@/utils/iridescentSilk";
import { mountLiquidFluid } from "@/utils/liquidFluid";

/**
 * ★ 把 error 收敛成纯字符串，绝不把「请求异常拦截:{...}」原始 JSON 展示给用户。
 *   优先取拦截器记下的失败原因快照（后端权威 msg），再尝试从错误对象 / 字符串里提取 msg。
 */
const safeErrorText = (error) => {
  const failure = getLoginFailure();
  if (failure.msg) return failure.msg;
  if (typeof error === "string") {
    const jsonStart = error.indexOf("{");
    if (jsonStart >= 0) {
      try {
        const parsed = JSON.parse(error.slice(jsonStart));
        if (parsed && parsed.msg) return String(parsed.msg);
      } catch {
        // 不是 JSON，按普通字符串处理
      }
    }
    return error;
  }
  const data = error?.response?.data;
  if (data?.msg) return String(data.msg);
  if (error?.message) return String(error.message);
  return "注册失败";
};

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
    // ★ 后端注册接口要求 username / password / email，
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
          // ★ 规则与后端 PasswordPolicyValidator 一致：8~128 位 + ≥3 种字符类型
          if (!value || value.length < 8) {
            callback(new Error("密码至少需要 8 位"));
          } else if (value.length > 128) {
            callback(new Error("密码不能超过 128 位"));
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
const submitting = ref(false);
const router = useRouter();
const userStore = useUserStore();

// 处理注册
const handleReister = () => {
  // ★ 同步防重锁：validate 是异步的，必须在最前面置位，连点只提交一次
  if (submitting.value) return;
  if (!registerForm.value) return;
  submitting.value = true;
  registerForm.value.validate(async (valid) => {
    if (!valid) {
      submitting.value = false;
      return;
    }
    const param = {
      username: state.form.username,
      password: state.form.password,
      email: state.form.email,
    };
    try {
      // ★ 清掉上一次失败原因，避免串味
      clearLoginFailure();
      const { msg } = await register(param);
      ElMessage.success(msg || "注册成功");
      // ★ 注册即登录：后端 register 接口已经建立好 SESSION（establishSession），
      //   所以这里不用再跳登录页 —— 写入登录态标记后直接进主页，
      //   菜单与动态路由由路由守卫在 loaded=false 时统一加载。
      userStore.enterSession();
      router.replace("/");
    } catch (error) {
      // 拦截器已不再为注册接口弹全局提示，这里统一弹一次（用后端 msg，不展示原始 JSON）
      ElMessage.error(safeErrorText(error));
      submitting.value = false;
    }
  });
};

// 虹彩丝绸背景：铺满整页，卸载时必须清理（否则 WebGL 上下文与监听器泄漏）
const silkHost = ref(null);
let disposeSilk = null;
// 液态流体：一张画布铺满整卡，左右两栏共用同一份动效（丝绸仍是全屏最底层）
const fluidHost = ref(null);
let disposeFluid = null;

onMounted(() => {
  if (silkHost.value) disposeSilk = mountIridescentSilk(silkHost.value);
  if (fluidHost.value) disposeFluid = mountLiquidFluid(fluidHost.value);
});

onBeforeUnmount(() => {
  disposeSilk?.();
  disposeSilk = null;
  disposeFluid?.();
  disposeFluid = null;
});

// 暴露响应式变量
const { form, registerRules } = toRefs(state);
</script>

<style lang="scss" scoped>
.register-container {
  position: relative;
  min-height: 100vh;
  width: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
  box-sizing: border-box;
  overflow: hidden;
  /* ★ 透明：让 html 上的浅色极光渐变透上来（与 ERP 主界面同一套底板）。
     ⚠️ 必须 !important：iridescentSilk.js 会往宿主的 inline style 上写
     一行暗色 backgroundColor（降级底色），inline 样式压不过普通 CSS 规则，
     只有 !important 能把容器真正变透明。 */
  background: transparent !important;
}

.register-box {
  /* ★ 浅色玻璃卡片：与主界面 .erp-glass-card 同一套令牌 */
  position: relative;
  z-index: 1;
  width: 80%;
  max-width: 1000px;
  /* ★ 用 min() 限高：矮屏下 700px 固定高度会把内容顶出视口 */
  height: min(700px, 92vh);
  border-radius: var(--erp-glass-card-radius);
  overflow: hidden;
  box-shadow: var(--erp-glass-card-shadow);
  display: flex;
  border: 1px solid var(--erp-glass-card-border);
  /*
   * ★ 卡片自身的玻璃比主界面「薄」很多（主界面 blur 22px，这里 4px）：
   *   登录页卡片后面就是全屏丝绸画布，22px 会把丝光整个磨平，
   *   页面看着像一张静态图（用户反馈"这块怎么模糊了"）。
   *   白底也从 0.58 调透到 0.34 —— 里面两栏自己还有各自的玻璃层。
   */
  background-color: rgba(255, 255, 255, 0.34);
  backdrop-filter: blur(4px) saturate(160%);
  -webkit-backdrop-filter: blur(4px) saturate(160%);

  /* 注入的流体 canvas 铺满整卡、压在两栏内容之下 */
  > canvas {
    z-index: 0 !important;
  }
}

.register-form-container {
  position: relative;
  z-index: 1; /* 浮在整卡流体画布之上 */
  width: 50%;
  padding: 50px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  /* ★ 浅色玻璃：半透明白 + 轻微模糊。
     背后是 WebGL 丝绸/流体画布 —— 这层不能糊死：
     模糊半径一大，动效的丝光就被磨平了，看着像一张静态图。
     白底 0.52 保住墨色字的可读性，blur 3px 只做柔化不做磨平。 */
  background-color: rgba(255, 255, 255, 0.52);
  backdrop-filter: blur(3px);
  -webkit-backdrop-filter: blur(3px);
}

.logo-container {
  margin-bottom: 30px;
  text-align: center;

  .welcome-text {
    font-size: 28px;
    color: var(--erp-aurora-ink);
    margin-bottom: 10px;
    font-weight: 600;
  }

  .system-title {
    font-size: 18px;
    color: var(--erp-aurora-ink-soft);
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
      /* ★ 输入改浅色玻璃底 + 墨色字 */
      background-color: rgba(255, 255, 255, 0.62);
      box-shadow: 0 0 0 1px rgba(38, 51, 84, 0.16) inset;

      /* 聚焦态：主色描边（覆盖 Element 默认的 focus 阴影） */
      &.is-focus {
        box-shadow: 0 0 0 1px var(--el-color-primary-light-3) inset;
      }

      .el-input__inner {
        color: var(--erp-aurora-ink);

        &::placeholder {
          color: rgba(38, 51, 84, 0.42);
        }
      }
    }

    :deep(.el-input__prefix) {
      color: rgba(38, 51, 84, 0.55);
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
  /* ★ 协议文案改墨色，压在浅色玻璃上可读 */
  color: rgba(29, 36, 54, 0.72);

  :deep(.el-checkbox__label) {
    color: rgba(29, 36, 54, 0.72);
  }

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
  color: rgba(29, 36, 54, 0.7);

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
  z-index: 1; /* 文案浮在整卡流体画布之上 */
  overflow: hidden;
  /* ★ 右栏不加任何玻璃层（不要 background-color / backdrop-filter）：
     这一块的主角就是卡片里的流体动效，
     加了底色和模糊，动效就被糊成一片死白（用户反馈"看着模糊了"）。
     完全透出来，流体的粉彩晕才够鲜艳。 */

  .overlay {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 1;
    /* ★ 浅色玻璃渐变：压白到文案够读，不遮住动效纹理 */
    background: linear-gradient(
      180deg,
      rgba(255, 255, 255, 0.14),
      rgba(255, 255, 255, 0.32)
    );
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    padding: 40px;

    .slogan {
      color: var(--erp-aurora-ink);
      font-size: 32px;
      font-weight: 600;
      margin-bottom: 20px;
      text-align: center;
    }

    .description {
      color: rgba(29, 36, 54, 0.7);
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
    // ★ 必须 border-box：width:100% + padding:50px 若按 content-box 算，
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
    padding: 16px;
    min-height: 100vh;
    /* ★ 与 PC / 平板、登录页保持一致：透明，露出 html 上的浅色极光 */
    background: transparent !important;
    align-items: center;
    justify-content: center;
  }

  .register-box {
    width: 100%;
    /* ★ 与登录页手机端一致：居中卡片而不是铺满全屏。
       min-height:100vh + border-radius:0 会让卡片被拉成一整屏，
       表单内容只占上半截，下半截露出丝绸底，看起来像排版错乱。 */
    max-width: 420px;
    height: auto;
    min-height: 0;
    border-radius: var(--erp-glass-card-radius);
    box-shadow: var(--erp-glass-card-shadow);
    overflow: hidden;
  }

  // ★ 手机端隐藏插图：抢地方且挤得表单要滚动
  .register-image {
    display: none;
  }

  .register-form-container {
    padding: 32px 20px 24px;
    width: 100%;
    min-width: 0; /* flex 子项默认 min-width:auto，会被内容撑破容器 */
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

/* ============================================================
 * ★ 手机适配（≤767px）
 *   电脑版一行没动。手机上：单列全屏、品牌区缩小、输入框 16px/≥44、
 *   协议单列排开、提交按钮满宽 ≥48、底部链接单列，
 *   另外给动效背景加一层遮罩保证文字可读。
 * ============================================================ */
@media screen and (max-width: 767px) {
  .register-container {
    // ★ 内容比屏幕高时要能往下滚（overflow:hidden 会把顶部裁掉）
    min-height: 100vh;
    min-height: 100dvh;
    height: auto;
    padding: 12px;
    align-items: flex-start;
    justify-content: center;
    overflow-x: hidden;
    overflow-y: auto;
  }

  .register-box {
    width: 100%;
    max-width: 480px;
    height: auto;
    min-height: 0;
    border-radius: 16px;
    // ★ 上下居中用 auto 外边距（用 align-items:center 的话，
    //   内容比屏幕高时顶部会被裁掉且滚不回去）
    margin-top: auto;
    margin-bottom: auto;
  }

  // ★ 表单底色压实：WebGL 动效在后面晃，字必须压得住（浅色玻璃）
  //   但模糊保持小值 —— 手机上这块面积大，糊狠了整页看着是张静态图
  .register-form-container {
    padding: 24px 16px 20px;
    min-width: 0;
    background-color: rgba(255, 255, 255, 0.78);
    backdrop-filter: blur(5px);
    -webkit-backdrop-filter: blur(5px);
  }

  // 品牌区缩小
  .logo-container {
    margin-bottom: 16px;

    .welcome-text {
      font-size: 22px;
      margin-bottom: 6px;
    }

    .system-title {
      font-size: 14px;
    }
  }

  .register-form {
    max-width: 100%;

    .el-form-item {
      margin-bottom: 14px;
      width: 100%;
    }

    // 输入框：字号 16px（iPhone 小于 16 会自动放大整页）、高度 ≥44
    :deep(.el-input) {
      width: 100%;
      height: 46px;

      .el-input__wrapper {
        width: 100%;
        height: 46px;
        padding-left: 14px;
        box-sizing: border-box;
      }

      .el-input__inner {
        height: 44px;
        font-size: 16px;
      }
    }
  }

  // 协议：单列排开，别挤在一行里
  .agreement {
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    margin-bottom: 16px;
    font-size: 13px;

    .terms-link {
      margin-left: 0;
      display: inline-flex;
      align-items: center;
      min-height: 44px;
    }
  }

  // 提交按钮：满宽、高 ≥48
  .register-btn {
    width: 100%;
    height: 48px;
    font-size: 16px;
  }

  // 底部链接：单列排开（提示一行、链接一行）
  .login-link {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    margin-top: 16px;
    font-size: 14px;

    .back-to-login {
      margin-left: 0;
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding: 0 12px;
    }
  }

  /*
   * ★ 右侧插图在手机上不整块隐藏 —— 里面的文案（标语 + 副标题）
   *   是页面上真实存在的内容，直接 display:none 会让手机端「找不到这段字」。
   *   用卡片底部的一行小字，保留内容又不抢地方。
   */
  .register-image {
    display: block;
    width: 100%;
    height: auto;
    // 平板那档是 order:-1（横幅在顶），手机上放到卡片底部
    order: 0;
    padding: 0 16px 16px;
    // 跟表单同一层的浅色玻璃底，别让动效在卡片底部露出一条亮带
    background-color: rgba(255, 255, 255, 0.86);

    .overlay {
      position: static;
      display: flex;
      flex-direction: row;
      align-items: baseline;
      justify-content: center;
      gap: 8px;
      padding: 0;
      background: none;

      .slogan {
        margin-bottom: 0;
        font-size: 13px;
      }

      .description {
        font-size: 12px;
      }
    }
  }
}
/*
 * ★ 手机 / 平板（≤1023）：可点范围 ≥44×44
 *
 *   协议勾选框和「服务条款」链接默认只有 16~32px 高，
 *   手机上点不准 —— 平板（768~1023）同样处理。
 */
@media screen and (max-width: 1023px) {
  .agreement {
    .el-checkbox {
      min-height: 44px;
    }

    .terms-link {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
    }
  }
}
</style>
