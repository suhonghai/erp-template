<template>
  <!-- ★ 虹彩丝绸背景铺满整个登录页（WebGL 动效保留）；表单浮在其上。
       容器底色透明，让 html 上的浅色极光渐变透上来 -->
  <div ref="silkHost" class="login-container">
    <!-- ★ 一张流体画布铺满整卡，左右两栏共用（比两个 WebGL 实例省一半开销） -->
    <div ref="fluidHost" class="login-box">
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
              @keydown.enter="handleLoginKeydown"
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

          <!-- ★ 图形验证码 -->
          <el-form-item prop="captcha" class="captcha-item">
            <el-input
              v-model="form.captcha"
              placeholder="请输入验证码"
              tabindex="3"
              class="captcha-input"
              @keydown.enter="handleLoginKeydown"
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
              @click="refreshCaptcha()"
            />
            <el-button
              v-else
              class="captcha-image captcha-image--placeholder"
              :loading="captchaLoading"
              @click="refreshCaptcha()"
            >
              获取
            </el-button>
          </el-form-item>

          <div class="form-actions">
            <a href="javascript:;" class="forgot-password">忘记密码?</a>
          </div>

          <el-button
            :loading="loading"
            :disabled="loading || !captchaReady"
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

      <!-- 右侧：文案浮在整卡流体之上 -->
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
import {
  reactive,
  ref,
  toRefs,
  onMounted,
  onBeforeUnmount,
  computed,
  nextTick,
} from "vue";
import { mountIridescentSilk } from "@/utils/iridescentSilk";
import { mountLiquidFluid } from "@/utils/liquidFluid";
import { useRouter } from "vue-router";
// ★ 用 Pinia
import { useUserStore, waitForLogout } from "@/stores/user";
import { title } from "@/config";
import { ElMessage } from "element-plus";
import { Hide, View, User, Lock, Key } from "@element-plus/icons-vue";
import { getCaptcha } from "@/api/user";
import { getLoginFailure, clearLoginFailure } from "@/utils/request";

/**
 * ★ 把登录失败整理成「纯原始值」的诊断信息（只允许 string / number 出去）。
 *
 *   为什么要这么较真：axios 的 error 对象上挂着 request(XMLHttpRequest) /
 *   response 等互相引用的字段，浏览器扩展（React Devtools 的 installHook.js、
 *   Vue Devtools）重写 console.* 之后会顺手把参数深展开，循环引用直接把调用栈
 *   打爆 —— 报出来的是一句没法排查的 "Maximum call stack size exceeded"。
 *   所以这里绝不把任何对象交给 console，只给字符串。
 *
 *   另外失败原因优先取「拦截器记下的快照」（HTTP 状态码 + 后端 msg）：
 *   那是后端给的权威结论，比从 error 对象里刨要稳，也不会被扩展打断。
 */
const describeLoginError = (error) => {
  let name = "";
  let message = "";
  let stack = "";
  try {
    if (error && typeof error === "object") {
      if (typeof error.name === "string") name = error.name;
      if (typeof error.message === "string") message = error.message;
      if (typeof error.stack === "string") {
        stack = error.stack.split("\n").slice(0, 4).join(" | ");
      }
    } else if (typeof error === "string") {
      message = error;
    }
  } catch {
    // 连取值都可能抛（代理/自定义 getter），忽略，拿下面的兜底
  }

  const failure = getLoginFailure();
  const reason = failure.msg || message || "未知错误";
  const parts = [];
  if (failure.status) parts.push(`HTTP ${failure.status}`);
  if (failure.code) parts.push(`业务码 ${failure.code}`);
  if (name) parts.push(name);
  // stack 第一行已经带了 message，带了栈就不重复贴 message
  if (!stack && message && message !== reason) parts.push(message);
  if (stack) parts.push(stack);

  // 「Maximum call stack size exceeded」= 栈被打爆，通常是浏览器扩展
  // 的 hook 在展开对象时炸了；这种要明确告诉用户，而不是只丢一句英文。
  const isStackOverflow = /call stack/i.test(message);

  return { reason, detail: parts.join(" · "), isStackOverflow };
};

/**
 * ★ 元素组件本身也炸了（扩展把渲染打断了）时的兜底提示：
 *   用原生 DOM 弹一条，保证「登录失败」在界面上一定看得见。
 */
const showPlainToast = (text) => {
  try {
    const el = document.createElement("div");
    el.textContent = text;
    el.setAttribute(
      "style",
      "position:fixed;top:24px;left:50%;transform:translateX(-50%);z-index:4000;" +
        "padding:10px 18px;border-radius:6px;background:#f56c6c;color:#fff;" +
        "font-size:14px;line-height:1.5;box-shadow:0 4px 16px rgba(0,0,0,.25);"
    );
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  } catch {
    // 连 DOM 都动不了，那就只能靠控制台了
  }
};


// 创建路由实例
const router = useRouter();
const userStore = useUserStore();

// 响应式状态
const state = reactive({
  form: {
    // ★ 刻意**不预填**用户名和密码。
    //   admin / LocalDev@12345 是 local profile 的开发凭证，
    //   生产环境（docker profile）根本不跑 LocalDevDataInitializer，
    //   预填的是一个**无效且误导**的密码，还等于把开发凭证摆在了页面上。
    //   管理员账号与密码在 deploy/.env 里，用户从那里抄。
    username: "",
    password: "",
    captcha: "",
  },
  rules: {
    username: [{ required: true, trigger: "blur", message: "请输入用户名" }],
    // ★ 登录只校验必填：后端登录仅 @NotBlank，历史账号可能是弱密码，
    //   不能套用注册时的密码策略校验（否则老账号被前端拦死）。
    password: [
      { required: true, trigger: "blur", message: "请输入密码" },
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
// 验证码未加载成功时禁止提交（后端强制校验验证码）
// ★ 换图期间也视为「未就绪」：换图时手里的 captchaId 已经被后端消费掉了，
//   这时候提交必然报「验证码错误或已过期」—— 不如先拦住。
const captchaReady = computed(
  () =>
    Boolean(captchaImage.value && captchaId.value) && !captchaLoading.value
);

/**
 * 拉取一张新验证码。
 * ★ 后端登录已强制校验验证码：拿不到验证码时禁止提交，页面提供「获取」按钮重新加载。
 *
 * @param notify 是否给用户可见反馈。
 *   登录失败后自动换图时传 true（用户需要知道「码换了，请重新输入」）；
 *   页面初次加载 / 用户手动点图换图时传 false —— 图变了本身就是反馈。
 * @returns 是否成功拿到验证码
 */
const refreshCaptcha = async (notify = false) => {
  captchaLoading.value = true;
  try {
    // ★ 刚退出登录时后端登出请求可能还在飞：等它清掉 SESSION cookie 再取验证码，
    //   否则并发请求会撞上已失效的 session → 401 error.session.expired
    await waitForLogout();
    const res = await getCaptcha();
    const data = (res && res.data) || {};
    captchaId.value = data.captchaId || "";
    const image = data.image || "";
    if (image.startsWith("data:")) {
      captchaImage.value = image;
    } else if (image) {
      // ★ SVG 的 MIME 必须是 image/svg+xml（早期漏了 +xml，浏览器不显示）
      const rawType = String(data.imageType || "png").toLowerCase();
      const mimeType = rawType.includes("/")
        ? rawType
        : rawType === "svg" || rawType === "svg+xml"
          ? "svg+xml"
          : rawType;
      captchaImage.value = `data:image/${mimeType};base64,${image}`;
    } else {
      captchaImage.value = "";
    }
    state.form.captcha = "";
    // ★ 图片与 captchaId 必须**成对**更新：只换图不换 id（或反之），
    //   提交时带的是已经被消费的旧 id → 必然报「验证码错误或已过期」。
    if (!captchaId.value || !captchaImage.value) {
      throw new Error("验证码数据不完整");
    }
    if (notify) {
      try {
        ElMessage.success("验证码已刷新，请重新输入");
      } catch {
        // 提示组件被扩展搞挂了也不能影响流程
      }
    }
    return true;
  } catch (error) {
    captchaImage.value = "";
    captchaId.value = "";
    if (notify) {
      try {
        ElMessage.error("验证码刷新失败，请点击验证码区域重新获取");
      } catch {
        showPlainToast("验证码刷新失败，请点击验证码区域重新获取");
      }
    }
    return false;
  } finally {
    captchaLoading.value = false;
  }
};

// 使用refs获取表单DOM引用
const loginForm = ref(null);
const password = ref(null);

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
// ★ 回车提交用 keydown 而不是 keyup，并排除输入法组词状态：
//   中文输入法下按 Enter 是「确认候选词」—— keydown 时 isComposing 为 true
//   （Safari 等浏览器 keyCode 为 229），此时不能触发登录；
//   而 keyup 时 compositionend 已经先触发了，isComposing 会变回 false，拦不住。
const handleLoginKeydown = (event) => {
  if (event && (event.isComposing || event.keyCode === 229)) return;
  handleLogin();
};

const handleLogin = () => {
  // ★ 同步防重锁：必须在 validate 之前置位。
  //   validate 是异步的，若等到回调里才置 loading，快速连点两次会在回调执行前
  //   双双通过校验 → 两次请求用同一个验证码 → 一成功一「验证码过期」。
  //   loading 同时驱动按钮的 :loading/:disabled 和回车键触发，一处锁全挡住。
  if (state.loading) return;
  state.loading = true;

  loginForm.value?.validate(async (valid) => {
    if (valid) {
      // ★ 验证码未加载成功（captchaId / 图片缺失）时禁止提交 —— 后端已强制校验，
      //   空验证码提交只会白挨一次失败。提示用户点击「获取」重新加载。
      if (!captchaId.value || !captchaImage.value || !state.form.captcha) {
        ElMessage.warning("验证码未加载，请点击「获取」重新加载后再试");
        state.loading = false;
        if (!captchaId.value || !captchaImage.value) refreshCaptcha();
        return;
      }

      try {
        // ★ 每次登录前清掉上一次失败原因，避免串味
        clearLoginFailure();
        // 调用 Pinia 的 login action
        // ★ 带上验证码（captchaId + captcha）；后端对缺省验证码是放行的，
        //   所以拿不到验证码图片时不会阻塞登录
        await userStore.login({
          username: state.form.username,
          password: state.form.password,
          captcha: state.form.captcha,
          captchaId: captchaId.value,
        });

        // 登录成功后回到会话过期前所在的页面（没有 redirect 时回首页）
        const { query } = router.currentRoute.value;
        const rawRedirect = Array.isArray(query.redirect)
          ? query.redirect[0]
          : query.redirect;
        // ★ 校验 redirect：只接受站内路径，且不能是固定页（避免旧 redirect 把用户带回登录/错误页）
        const fixedPaths = ["/login", "/register", "/401", "/404"];
        const redirectPath =
          typeof rawRedirect === "string" ? rawRedirect.split("?")[0] : "";
        const targetPath =
          typeof rawRedirect === "string" &&
          rawRedirect.startsWith("/") &&
          !rawRedirect.startsWith("//") &&
          !fixedPaths.includes(redirectPath)
            ? rawRedirect
            : "/";
        // redirect 可能自带 query（如 /system/menu?page=2），先解析再把其他 query 合并进去
        const target = router.resolve(targetPath);

        // 跳转到目标页面，导航守卫会负责加载用户信息与动态路由
        router.replace({
          path: target.path,
          query: { ...target.query, ...otherQuery.value },
        });

        // 不再手动处理后续逻辑，让导航守卫处理
      } catch (error) {
        // ★ 收尾顺序很重要：先复位状态、先换验证码，
        //   最后才打日志/弹提示。
        //   打日志和弹提示都可能被浏览器扩展（React Devtools / Vue Devtools）
        //   的 hook 打断并抛出异常 —— 一旦它们把状态复位挡住，
        //   登录按钮会永久停在 loading，用户看着就像「登录失败且再也点不了」。
        state.loading = false;
        // ★ 验证码是一次性的：后端登录「先验码后验密」，CaptchaService 用 GETDEL
        //   一次性消费 —— 登录请求只要发出（哪怕密码是错的）这张码就作废了。
        //   所以失败后**必须**换一张，否则第二次提交必然报「验证码错误或已过期」。
        //   这里不区分业务失败 / 网络异常：只要没登录成功就换一张，最稳。
        //   notify=true → 换完给用户一句可见反馈（新图 + 提示），不静默失败。
        refreshCaptcha(true);

        const info = describeLoginError(error);

        // 只打字符串：任何对象都可能被扩展的 console hook 深展开而爆栈
        try {
          const lines = [`[登录失败] ${info.reason}`];
          if (info.detail) lines.push(info.detail);
          if (info.isStackOverflow) {
            lines.push(
              "提示：Maximum call stack size exceeded 多半来自浏览器开发者工具扩展" +
                "（React Devtools / Vue Devtools 等）的 hook，关闭扩展后重试"
            );
          }
          console.error(...lines);
        } catch {
          // 控制台被扩展搞挂了也不能影响流程
        }

        // 界面提示：登录失败的原因由登录页统一给出（拦截器已不再为登录/注册接口弹提示）
        try {
          ElMessage.error(info.reason);
        } catch {
          showPlainToast(info.reason);
        }
      }
    } else {
      // ★ 表单校验没过：把同步锁放开，否则按钮永久禁用
      state.loading = false;
    }
  });
};

// 虹彩丝绸背景：mountIridescentSilk 返回清理函数，组件卸载时必须调用，
// 否则 WebGL 上下文和 pointer/Resize/Intersection 监听器会泄漏。
const silkHost = ref(null);
let disposeSilk = null;

// 液态流体：一张画布铺满整卡，左右两栏共用同一份动效（丝绸仍是全屏最底层）。
// mount 返回清理函数，卸载时必须调用，否则 WebGL 上下文和监听器会泄漏。
const fluidHost = ref(null);
let disposeFluid = null;

// 生命周期钩子
onMounted(() => {
  if (router.currentRoute.value.query.redirect) {
    state.redirect = router.currentRoute.value.query.redirect;
  }
  // 进入登录页就拉一张验证码
  refreshCaptcha();

  if (silkHost.value) disposeSilk = mountIridescentSilk(silkHost.value);
  if (fluidHost.value) disposeFluid = mountLiquidFluid(fluidHost.value);
});

onBeforeUnmount(() => {
  disposeSilk?.();
  disposeSilk = null;
  disposeFluid?.();
  disposeFluid = null;
});

// 暴露给模板的变量
const { form, rules, loading, passwordType, redirect } = toRefs(state);
</script>

<style lang="scss" scoped>
.login-container {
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

.login-box {
  /* ★ 浅色玻璃卡片：与主界面 .erp-glass-card 同一套令牌 */
  position: relative;
  z-index: 1;
  width: 80%;
  max-width: 1000px;
  /* ★ 用 min() 限高：矮屏（如 1440×700）下 700px 固定高度会把内容顶出视口 */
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

  /* ★ 注入的流体 canvas 铺满整卡，压在两栏内容之下（内容是 z-index:1） */
  > canvas {
    position: absolute;
    inset: 0;
    z-index: 0;
  }
}

.login-form-container {
  position: relative;
  z-index: 1; /* 浮在整卡玻璃之上 */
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
  margin-bottom: 40px;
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

.login-form {
  flex: 1;

  .el-form-item {
    margin-bottom: 24px;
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

  .show-pwd {
    position: absolute;
    right: 15px;
    top: 14px;
    font-size: 16px;
    color: rgba(38, 51, 84, 0.6);
    cursor: pointer;
    user-select: none;
  }
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 20px;
  /* ★ 记住我文案改墨色 */
  color: rgba(29, 36, 54, 0.72);

  :deep(.el-checkbox__label) {
    color: rgba(29, 36, 54, 0.72);
  }

  .forgot-password {
    color: var(--el-color-primary);
    text-decoration: none;
    /* ★ 不许折行：flex 项的 min-content 只有最后一个字符（「?」），
       容器一窄整句话就被压成两行（探针报 wrap）。
       加 nowrap + 不许收缩，链接始终完整一行。 */
    white-space: nowrap;
    flex: 0 0 auto;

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
  background: linear-gradient(90deg, var(--el-color-primary) 0%, var(--el-color-primary-light-2) 100%);
  border: none;
  margin-top: 10px;

  &:hover {
    background: linear-gradient(90deg, var(--el-color-primary-light-2) 0%, var(--el-color-primary) 100%);
  }
}

.register-link {
  margin-top: 20px;
  text-align: center;
  font-size: 14px;
  color: rgba(29, 36, 54, 0.7);

  .create-account {
    color: var(--el-color-primary);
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
  z-index: 1; /* 文案浮在整卡玻璃之上 */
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
    /* ★ 浅色玻璃渐变：压白到文案够读，不遮住极光色场 */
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
// ★ 三端布局约定：
//   > 992px —— 左表单 + 右插图（两栏）；
//   ≤ 992px —— 上下堆叠（插图变成顶部横幅），表单本身限宽居中，
//              不再被插图挤成一条窄缝；
//   ≤ 576px —— 插图整块隐藏，表单占满整屏（手机上插图纯属抢地方）。
@media screen and (max-width: 992px) {
  .login-container {
    // ★ 用 min-height 而不是 height：内容比视口高时要能往下滚，
    //   固定 height + align-items:center 会把顶部内容顶出视口。
    min-height: 100vh;
    height: auto;
    // ★ 左右也要留白：不能写 `24px 0`，在 768px（iPad Mini）这类宽度下
    //   卡片直接贴到视口两边，中间这档（576~992）看起来很挤。
    padding: 24px;
    box-sizing: border-box;
  }

  .login-box {
    width: 100%;
    // ★ 中间这档限宽居中：与手机（420px）、PC（1000px）都留出边距
    max-width: 720px;
    flex-direction: column;
    height: auto;
    max-height: none;
    overflow-y: visible;
    box-sizing: border-box;
  }

  .login-form-container,
  .login-image {
    width: 100%;
    // ★ 必须 border-box：width:100% + padding:50px 若按 content-box 算，
    //   实际宽度 = 100% + 100px，多出来的 100px 被 login-box 的
    //   overflow:hidden 直接裁掉 —— 表单右侧的输入框少了一截。
    box-sizing: border-box;
  }

  .login-form-container {
    padding: 40px 32px;
  }

  // 表单本身限宽居中，避免在平板上被拉成一整行
  .login-form {
    width: 100%;
    max-width: 420px;
    margin: 0 auto;
  }

  .login-image {
    height: 180px;
    order: -1;
    flex: 0 0 auto;
  }
}

@media screen and (max-width: 576px) {
  .login-container {
    padding: 16px;
    min-height: 100vh;
    // ★ 与 PC / 平板保持一致：透明，露出 html 上的浅色极光
    background: transparent !important;
    align-items: center;
    justify-content: center;
  }

  .login-box {
    width: 100%;
    max-width: 420px;
    height: auto;
    min-height: 0;
    // ★ 保留 card：圆角 + 阴影（清成 0 / none 的话手机端就看不到卡片了）
    border-radius: var(--erp-glass-card-radius);
    box-shadow: var(--erp-glass-card-shadow);
    overflow: hidden;
  }

  // ★ 手机端隐藏右侧插图：全屏丝绸本身就是背景，不需要再来一条横幅
  .login-image {
    display: none;
  }

  .login-form-container {
    padding: 32px 20px 24px;
    width: 100%;
    min-width: 0; /* flex 子项默认 min-width:auto，会被验证码图片撑破容器 */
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
    margin-left: 0 !important;
    // ★ 类名是 `el-form-item__content`（Element Plus 的前缀是 el-），
    //   写成 `.captcha-item__content` 匹配不到任何元素，flex 布局压根不会生效
    display: flex;
    // ★★ 必须显式 nowrap —— Element Plus 给 `.el-form-item__content` 的默认是
    //   `flex-wrap: wrap`（为了响应式 label）。不覆盖它的话：
    //   输入框占满整行（313px）+ 验证码图（112px）超出容器 → **图片换行到下一行**
    //   （iPad Pro 13 竖屏 1032px 下实测就是这个现象）。
    flex-wrap: nowrap;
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
    // ★ 要 !important：`.login-form :deep(.el-input) { width: 100% }` 与本条
    //   特异性相同、却写在前面，导致本条的 width:auto 被压掉，
    //   输入框仍占满整行，把验证码图片挤到下一行。
    width: auto !important;
  }
}

.captcha-image {
  width: 110px;
  height: 40px;
  flex: 0 0 110px;
  border-radius: 4px;
  border: 1px solid rgba(38, 51, 84, 0.16);
  background-color: rgba(255, 255, 255, 0.5);
  cursor: pointer;
  object-fit: cover;

  &--placeholder {
    font-size: 13px;
    color: rgba(38, 51, 84, 0.6);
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

/* ============================================================
 * ★ 手机适配（≤767px）
 *   电脑版一行没动。手机上：单列全屏、品牌区缩小、输入框 16px/≥44、
 *   「记住我 / 忘记密码」一行放得下、提交按钮满宽 ≥48、
 *   底部链接单列排开，另外给动效背景加一层遮罩保证文字可读。
 * ============================================================ */
@media screen and (max-width: 767px) {
  .login-container {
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

  .login-box {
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
  .login-form-container {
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

  .login-form {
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
        // 右边给「显示密码」的眼睛让出位置
        padding-right: 44px;
        box-sizing: border-box;
      }

      .el-input__inner {
        height: 44px;
        font-size: 16px;
      }
    }
  }

  // 「显示密码」：可点范围撑到 44×44
  .login-form .show-pwd {
    top: 1px;
    right: 1px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    font-size: 18px;
  }

  // 验证码图片也要够大（点不准就换不了验证码）
  .captcha-image {
    height: 44px;
  }

  // 「忘记密码」一行放得下
  .form-actions {
    flex-direction: row;
    align-items: center;
    justify-content: flex-end;
    width: 100%;
    margin-bottom: 16px;
    font-size: 14px;

    .forgot-password {
      margin-top: 0;
      // 可点范围 ≥44×44
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding: 0 4px;
    }
  }

  // 提交按钮：满宽、高 ≥48
  .login-button {
    width: 100%;
    height: 48px;
    font-size: 16px;
    margin-top: 4px;
  }

  // 底部链接：单列排开（提示一行、链接一行）
  .register-link {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    margin-top: 16px;
    font-size: 14px;

    .create-account {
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
  .login-image {
    display: block;
    width: 100%;
    height: auto;
    // 平板那档是 order:-1（横幅在顶），手机上放到卡片底部
    order: 0;
    padding: 0 16px 16px;
    // 跟表单同一层的浅色玻璃底，别让动效在卡片底部露出一条亮带
    // （别压太实 —— 这条是纯文字，压太实等于把动效切掉）
    background-color: rgba(255, 255, 255, 0.58);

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
 *   这几个是「图标 / 文字链接」形态的按钮，本身没有按钮框，
 *   默认只有 16~32px 高 —— 手机上点不准。
 *   平板（768~1023）同样要处理：那边也是手指操作。
 */
@media screen and (max-width: 1023px) {
  /* 「显示 / 隐藏密码」的小图标 */
  .show-pwd {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 44px;
    min-height: 44px;
  }

  /* 「忘记密码?」链接 */
  .forgot-password {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }

  /* 图形验证码（点一下刷新） */
  .captcha-image {
    min-height: 44px;
    height: 44px;
  }
}
</style>
