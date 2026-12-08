/* 公共引入,勿随意修改,修改时需经过确认 */
import "./support";
import "@/styles/vab.scss";
import "@/config/permission";
// 不再导入vab-icon
import VabPermissions from "layouts/Permissions";
import Vab from "@/utils/vab";
import ElementPlus from "element-plus";
import "element-plus/dist/index.css";
import * as ElementPlusIconsVue from "@element-plus/icons-vue";
import { faToElIcon } from "@/utils/vab";
import { defineComponent, h, type App, type PropType } from "vue";

// 创建全局VabIcon组件，用于替换之前的vab-icon
const VabIcon = defineComponent({
  name: "VabIcon",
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

  // 注册VabIcon组件，替代之前的vab-icon
  app.component("VabIcon", VabIcon);

  // 注册自定义插件
  app.use(Vab);
  app.use(VabPermissions);
};
