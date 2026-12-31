import { loadingText, messageDuration, title } from "@/config";
import {
  ElLoading,
  ElMessage,
  ElMessageBox,
  ElNotification,
} from "element-plus";
import type { MessageType } from "element-plus";
import { getAccessToken } from "@/utils/accessToken";
import type { App } from "vue";

/**
 * ★ FontAwesome 风格图标名 → Element Plus 图标组件名 的映射表
 *   （导出给图标选择器用；改这里，菜单管理里的可选图标自动跟着变）
 */
export const iconMap: Record<string, string> = {
    // 常用图标
    user: "User",
    "user-alt": "User",
    "mobile-alt": "Cellphone",
    "envelope-open": "Message",
    unlock: "Unlock",
    download: "Download",
    star: "Star",
    users: "User",
    coffee: "Coffee",
    "code-branch": "Share",
    gem: "Trophy",
    palette: "Brush",
    "info-circle": "InfoFilled",
    crown: "Trophy",
    edit: "Edit",
    "exchange-alt": "Sort",
    "sync-alt": "Refresh",
    "mouse-pointer": "Pointer",
    route: "Connection",
    check: "Check",
    "arrow-right": "ArrowRight",
    "shopping-cart": "ShoppingCart",
    "paint-brush": "Brush",
    "check-circle": "SuccessFilled",
    bug: "Warning",
    search: "Search",
    "expand-arrows-alt": "FullScreen",
    "compress-arrows-alt": "ScaleToOriginal",
    redo: "Refresh",

    // 基础图标
    home: "HomeFilled",
    marker: "Location",
    "box-open": "Box",
    "horse-head": "Promotion",

    // 常用图标
    "chart-line": "TrendCharts",
    "chart-pie": "PieChart",
    "chart-bar": "Histogram",
    table: "Grid",
    form: "Document",
    "list-ul": "List",
    "user-cog": "Setting",
    cog: "Setting",
    cogs: "Tools",
    tools: "Tools",
    wrench: "Tools",
    code: "Monitor",
    "file-code": "Document",
    "file-alt": "Document",
    "folder-open": "Folder",
    folder: "FolderOpened",
    "folder-plus": "FolderAdd",
    "calendar-alt": "Calendar",
    image: "Picture",
    images: "PictureFilled",
    video: "VideoPlay",
    music: "Headset",
    store: "Shop",
    "credit-card": "CreditCard",
    "money-bill": "Money",
    "dollar-sign": "Money",
    comments: "ChatDotRound",
    comment: "ChatLineRound",
    envelope: "Message",
    bell: "Bell",
    database: "Collection",
    server: "Monitor",
    desktop: "Monitor",
    mobile: "Cellphone",
    tablet: "Cellphone",
    lock: "Lock",
    shield: "Lock",
    "exclamation-triangle": "Warning",
    "exclamation-circle": "Warning",
    "question-circle": "QuestionFilled",
    "times-circle": "CircleCloseFilled",
    plus: "Plus",
    minus: "Minus",
    times: "Close",
    filter: "Filter",
    bars: "Menu",
    th: "Grid",
    "th-large": "Grid",
    "ellipsis-v": "More",
    "ellipsis-h": "More",
    "caret-down": "ArrowDown",
    "caret-up": "ArrowUp",
    "caret-left": "ArrowLeft",
    "caret-right": "ArrowRight",
    "arrow-down": "ArrowDown",
    "arrow-up": "ArrowUp",
    "arrow-left": "ArrowLeft",
    undo: "RefreshLeft",
    sync: "Refresh",
    refresh: "Refresh",
    "sign-out-alt": "SwitchButton",

    // ---- ERP 业务图标（给菜单/业务模块用，商品/订单/财务/仓库/系统管理…） ----
    goods: "Goods",
    order: "Tickets",
    invoice: "Ticket",
    sale: "Sell",
    purchase: "ShoppingTrolley",
    "price-tag": "PriceTag",
    discount: "Discount",
    present: "Present",
    warehouse: "House",
    logistics: "Van",
    ship: "Ship",
    finance: "Wallet",
    coin: "Coin",
    supplier: "Briefcase",
    customer: "Avatar",
    member: "UserFilled",
    service: "Service",
    opportunity: "Opportunity",
    project: "Management",
    contract: "DocumentChecked",
    report: "DataAnalysis",
    dashboard: "DataBoard",
    analysis: "Odometer",
    dict: "Notebook",
    config: "SetUp",
    notice: "Notification",
    log: "Memo",
    operlog: "Operation",
    timer: "Timer",
    task: "Finished",
    monitor: "Monitor",
    cpu: "Cpu",
    key: "Key",
    message: "ChatSquare",
    magic: "MagicStick",
    link: "Link",
    upload: "Upload",
    print: "Printer",
    copy: "CopyDocument",
    share: "Share",
    paperclip: "Paperclip",
    files: "Files",
    post: "Postcard",
    company: "OfficeBuilding",
    view: "View",
    hide: "Hide",
    delete: "Delete",
    sort: "Sort",
    flag: "Flag",
    aim: "Aim",
    rank: "Rank",
    clock: "Clock",
    alarm: "AlarmClock",
    phone: "Phone",
    medal: "Medal",
    guide: "Compass",

    // 品牌图标
    github: "Platform",
    qq: "ChatDotRound",

    // 默认情况
    default: "More",
  };

/**
 * 将FontAwesome图标名转换为Element Plus图标组件名
 * @param icon FontAwesome图标配置，例如['fas', 'user']或直接的图标名称
 * @returns Element Plus图标组件名
 */
export const faToElIcon = (icon: string | string[]): string => {
  // 如果是数组，获取第二个元素（图标名）
  // 如果不是数组，直接使用icon作为图标名
  const iconName = Array.isArray(icon) ? icon[1] : icon;

  // 返回映射的Element Plus图标名，如果没有映射则返回默认图标
  return iconMap[iconName] || iconMap["default"];
};

/** 图标选择器的一个可选项 */
export interface ErpIconOption {
  /** 存库的值（iconMap 的 key，如 cog） */
  name: string;
  /** 中文名（选择器里展示，帮用户看懂这个图标是什么） */
  label: string;
  /** 实际渲染的 Element Plus 图标组件名 */
  elIcon: string;
}

/**
 * ★ 图标选择器里**可选**的图标清单（[存库名, 中文名]）
 *
 *   为什么不直接把 iconMap 整个铺出来：
 *     iconMap 里有一堆同义别名（user / user-alt / users 全是 User 图标），
 *     全铺出来面板里会出现一堆长得一模一样的格子，用户反而更懵。
 *     这里只挑「一个图标一个格子」的常用项，按语义分组排好序。
 *   新增图标：先在 iconMap 里加映射，再在这里加一行（有测试盯着两者一致）。
 */
const ICON_CHOICES: ReadonlyArray<readonly [string, string]> = [
  // 常用
  ["home", "首页"],
  ["user", "用户"],
  ["cog", "设置"],
  ["shield", "权限"],
  ["list-ul", "列表"],
  ["form", "表单"],
  ["table", "表格"],
  ["folder-open", "文件夹"],
  ["edit", "编辑"],
  ["search", "搜索"],
  ["bell", "通知"],
  ["database", "数据库"],

  // 商品 / 订单 / 交易
  ["goods", "商品"],
  ["order", "订单"],
  ["sale", "销售"],
  ["purchase", "采购"],
  ["invoice", "发票"],
  ["contract", "合同"],
  ["customer", "客户"],
  ["supplier", "供应商"],
  ["store", "门店"],
  ["shopping-cart", "购物车"],
  ["logistics", "物流"],
  ["ship", "发货"],
  ["warehouse", "仓库"],
  ["box-open", "库存"],
  ["horse-head", "促销"],
  ["discount", "折扣"],
  ["price-tag", "价格标签"],
  ["present", "赠品"],

  // 财务
  ["finance", "财务"],
  ["coin", "资金"],
  ["money-bill", "金额"],
  ["credit-card", "支付"],
  ["gem", "奖牌"],
  ["medal", "勋章"],

  // 数据与图表
  ["chart-line", "趋势图"],
  ["chart-bar", "柱状图"],
  ["chart-pie", "饼图"],
  ["report", "报表"],
  ["dashboard", "数据看板"],
  ["analysis", "统计"],
  ["rank", "排行"],

  // 系统管理
  ["company", "部门"],
  ["post", "岗位"],
  ["member", "角色/会员"],
  ["dict", "字典"],
  ["config", "参数配置"],
  ["notice", "公告"],
  ["message", "消息"],
  ["log", "日志"],
  ["operlog", "操作日志"],
  ["timer", "定时任务"],
  ["task", "任务"],
  ["monitor", "系统监控"],
  ["cpu", "服务器"],
  ["key", "密钥授权"],
  ["magic", "代码生成"],
  ["route", "路由"],
  ["calendar-alt", "日历"],

  // 通用业务对象
  ["service", "售后客服"],
  ["opportunity", "商机"],
  ["project", "项目"],
  ["clock", "时间"],
  ["alarm", "提醒"],
  ["flag", "标记"],
  ["aim", "目标"],
  ["phone", "电话"],
  ["guide", "导航"],

  // 内容与沟通
  ["comments", "评论"],
  ["comment", "留言"],
  ["envelope", "邮件"],
  ["image", "图片"],
  ["images", "图库"],
  ["video", "视频"],
  ["music", "音乐"],
  ["files", "文档"],
  ["paperclip", "附件"],
  ["coffee", "咖啡"],

  // 操作与状态
  ["plus", "新增"],
  ["minus", "减少"],
  ["delete", "删除"],
  ["check", "完成"],
  ["check-circle", "成功"],
  ["info-circle", "提示"],
  ["question-circle", "疑问"],
  ["exclamation-triangle", "警告"],
  ["times-circle", "失败"],
  ["times", "关闭"],
  ["filter", "筛选"],
  ["sort", "排序"],
  ["bars", "菜单"],
  ["ellipsis-v", "更多"],
  ["view", "查看"],
  ["hide", "隐藏"],
  ["download", "下载"],
  ["upload", "上传"],
  ["print", "打印"],
  ["copy", "复制"],
  ["share", "分享"],
  ["link", "链接"],
  ["star", "收藏"],
  ["sync", "刷新"],
  ["undo", "撤销"],
  ["unlock", "解锁"],
  ["lock", "锁定"],
  ["mouse-pointer", "指针"],
  ["marker", "定位"],

  // 方向与设备
  ["sign-out-alt", "退出"],
  ["expand-arrows-alt", "全屏"],
  ["compress-arrows-alt", "还原"],
  ["arrow-up", "上箭头"],
  ["arrow-down", "下箭头"],
  ["arrow-left", "左箭头"],
  ["arrow-right", "右箭头"],
  ["mobile", "手机"],
  ["cogs", "工具"],
  ["github", "平台"],
];

/** 图标选择器的可选项（由 ICON_CHOICES 派生，elIcon 直接取自 iconMap） */
export const ICON_OPTIONS: ErpIconOption[] = ICON_CHOICES.map(
  ([name, label]) => ({
    name,
    label,
    elIcon: iconMap[name] ?? iconMap["default"],
  })
);

const install = (app: App) => {
  // 全局方法
  const erp = {
    /* 全局accessToken */
    get accessToken() {
      return getAccessToken();
    },
    /* 全局标题 */
    get title() {
      return title;
    },
    /* 全局加载层 */
    loading: (options: Record<string, any> = {}) => {
      const defaultOptions = {
        lock: true,
        text: loadingText,
        background: "rgba(0, 0, 0, 0.7)",
      };
      return ElLoading.service({ ...defaultOptions, ...options });
    },
    /* 全局多彩加载层 */
    colorfulLoading: (options: Record<string, any> = {}) => {
      let defaultOptions = {
        lock: true,
        text: loadingText,
        spinner: "dots",
        background: "rgba(0, 0, 0, 0.7)",
      };
      if (options.spinner) {
        defaultOptions.spinner = options.spinner;
      }
      return ElLoading.service({ ...defaultOptions, ...options });
    },
    /* 全局Message */
    message: (
      message: string,
      type: MessageType = "info",
      options: Record<string, any> = {}
    ) => {
      if (message) {
        const defaultOptions = {
          message,
          type,
          duration: messageDuration,
        };
        return ElMessage({ ...defaultOptions, ...options });
      }
    },
    /* 全局Alert */
    alert: (content: string, options: Record<string, any> = {}) => {
      const defaultOptions = {
        closeOnClickModal: false,
        closeOnPressEscape: false,
        showClose: true,
        ...options,
      };
      return ElMessageBox.alert(content, "温馨提示", defaultOptions);
    },
    /* 全局Confirm */
    confirm: (content: string, options: Record<string, any> = {}) => {
      const defaultOptions = {
        closeOnClickModal: false,
        closeOnPressEscape: false,
        ...options,
      };
      return ElMessageBox.confirm(content, "温馨提示", defaultOptions);
    },
    /* 全局Notification */
    notification: (message: string, options: Record<string, any> = {}) => {
      if (message) {
        ElNotification({
          title: "温馨通知",
          message,
          ...options,
        });
      }
    },
  };

  app.config.globalProperties.$erp = erp;
};

export default {
  install,
};
