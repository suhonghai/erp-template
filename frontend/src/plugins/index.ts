/* 公共引入,勿随意修改,修改时需经过确认 */
import "./support";
import "@/styles/erp.scss";
import "@/config/permission";
// 不再导入erp-icon
import Erp from "@/utils/icons";
import ElementPlus from "element-plus";
import "element-plus/dist/index.css";
// ★ 品牌主色覆盖层 —— 必须在 element-plus 之后（它要压过 Element 自带的 :root）
import "@/styles/element-variables.scss";
// ★ 柔光环境层（html 渐变底板 + 毛玻璃卡片）—— 必须在 element-plus 之后
//   （Element 的 .el-card 等同优先级规则会盖掉这里的玻璃样式）
import "@/styles/aurora.scss";
// ★ 公共玻璃浮层适配层（EP 的 el-menu 横向子菜单浮层 → 玻璃材质）
//   必须在 element-plus 之后：Element 自带的 .el-popper.is-light 有白底+边框，
//   同优先级时要靠「后引入」才能压住。
import "@/styles/glass-popover.scss";
// ★ 横向布局的顶栏（浅色玻璃 + 深墨，跟纵向顶栏同一套视觉语言）
//   必须在 element-plus 之后：要压过 Element 的 el-menu / el-avatar 默认配色。
import "@/styles/horizontal-top.scss";
// ★ 手机 / 平板适配（≤1023px 生效，电脑版不受影响）
//   底部筛选面板、满屏弹窗、浮层不出屏、44×44 点击区、16px 输入框字号。
//   必须放在 element-plus 之后：要压过 Element 自带的 .el-dialog / .el-button 规则。
import "@/styles/mobile.scss";
import * as ElementPlusIconsVue from "@element-plus/icons-vue";
import { faToElIcon } from "@/utils/icons";
import { defineComponent, h, type App, type PropType } from "vue";

// 创建全局 ErpIcon 组件（把 FontAwesome 图标名映射成 Element Plus 图标）
const ErpIcon = defineComponent({
  name: "ErpIcon",
  props: {
    icon: {
      type: [String, Array] as PropType<string | string[]>,
      required: true,
    },
  },
  setup(props) {
    return () => {
      const iconName = faToElIcon(props.icon);
      return h("el-icon", {}, [h(iconName)]);
    };
  },
});

export default (app: App) => {
  // 注册Element Plus
  app.use(ElementPlus);

  // 注册所有Element Plus图标
  for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
    app.component(key, component);
  }

  // 注册 ErpIcon 组件
  app.component("ErpIcon", ErpIcon);

  // 注册自定义插件
  app.use(Erp);
  // ⚠️ v-permissions 指令（layouts/Permissions）**不在这里注册**：
  //   它在 src/main.ts 里 app.use(permissions) —— 同一个插件对象注册两次，
  //   Vue 会告警「Plugin has already been applied to target app.」。
};
