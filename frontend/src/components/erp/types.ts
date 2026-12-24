/**
 * ★ ERP 通用组件的共享类型定义
 *
 *   CrudTable / SearchForm 的列定义、查询字段定义在这里集中定义，
 *   组件与业务页面（views/system/**）都从这里引入 —— 保证
 *   「组件声明的类型」和「页面传的数据」是同一份契约。
 *
 *   ★ 纯类型文件，不含任何运行时逻辑。
 */
import type { Component } from "vue";

/** el-tag 的 type 取值（Element Plus 不接受空串） */
export type TagType = "success" | "info" | "warning" | "danger" | "primary";

/** 状态列的选项 [{ label, value, type }] */
export interface CrudColumnOption {
  label?: string;
  /** 选项值（el-radio / el-option 的 key 与 value 都用它） */
  value: string | number;
  /** 该选项对应的标签颜色 */
  type?: TagType;
}

/** 列定义 */
export interface CrudColumn {
  /** 字段名 */
  prop: string;
  /** 表头文案（必填 —— 导出列（ExcelColumn）也要求它） */
  label: string;
  /**
   * 列宽。
   * ★ 要装得下内容：一个默认尺寸的 el-tag 约 56px + 单元格左右 padding（约 24px）
   *   → 标签列至少 80px；纯文字列 60~80px 足够。
   *   宽度不够时 el-table 会显示省略号、或把内容压成一小点。
   */
  width?: number | string;
  /**
   * 最小列宽（可伸缩列用）。
   * ⚠️ 树形表格的第一列还要给**展开箭头的缩进**留出空间（每级约 20px）。
   */
  minWidth?: number | string;
  align?: "left" | "center" | "right";
  fixed?: boolean | string;
  sortable?: boolean | string;
  /** 内置渲染方式：status（状态标签）/ index（序号），其余走纯文本 */
  render?: "status" | "index" | string;
  /**
   * 自定义插槽名，默认 `col-${prop}`。
   * ⚠️ 树形表格（treeProps 有值）时，插槽里的内容容器要用 **inline-flex** ——
   *   块级 flex 会把 el-table 的展开箭头挤到上一行，树形看起来就错位了。
   */
  slot?: string;
  /** 状态列的候选项 */
  options?: CrudColumnOption[];
  /** 自定义取值 */
  formatter?: (row: any, value: any, column: CrudColumn) => any;
  /** 其余字段原样透传给 el-table-column */
  [key: string]: any;
}

/** 下拉/单选的候选项 */
export interface SearchFieldOption {
  label?: string;
  /** 选项值（el-option 的 key 与 value 都用它） */
  value: string | number;
}

/** 查询字段定义 */
export interface SearchField {
  /** 字段名（对应 modelValue 里的 key） */
  prop: string;
  /** 标签文案 */
  label?: string;
  /** 控件类型 */
  type?: "input" | "select" | "date" | "daterange" | "tree";
  /** select 的候选项 */
  options?: Array<SearchFieldOption | string | number>;
  /** 占位文案 */
  placeholder?: string;
  /** tree 控件的树数据 */
  data?: any[];
}

/**
 * ★ ErpSelect（公共下拉框）的候选项
 *   放在这里而不是组件文件里 —— `<script setup>` 不允许 export，
 *   而类型是「组件契约」的一部分，页面侧也要用同一份。
 */
export interface ErpSelectOption {
  /** 选项值 */
  value: string | number | boolean | Record<string, unknown>;
  /** 显示文本 */
  label: string;
  /** 左侧图标（Element Plus 图标组件或全局注册的组件名） */
  icon?: Component | string;
  /** 禁用 */
  disabled?: boolean;
}

/**
 * ★ ErpDropdown（公共下拉菜单）的候选项
 */
export interface ErpDropdownOption {
  /** 选项值（默认用作 command；也可以用 command 单独指定） */
  value?: string | number;
  /** 显示文本 */
  label?: string;
  /** 左侧图标（Element Plus 图标组件或全局注册的组件名） */
  icon?: Component | string;
  /** 传给 command 事件的命令值（不传就用 value） */
  command?: string | number;
  /** 危险项（删除 / 退出等，用危险色） */
  danger?: boolean;
  /** 禁用 */
  disabled?: boolean;
  /** 渲染成分隔线（不是菜单项） */
  divider?: boolean;
}
/**
 * ★ ErpOverflowActions（按钮溢出折叠）的操作项
 */
export interface OverflowAction {
  /** 唯一 key（下拉 command 用） */
  key: string;
  /** 文案 */
  label: string;
  /** 图标（Element Plus 图标组件或全局组件名） */
  icon?: Component | string;
  /** el-button 的 type **/
  type?: "primary" | "success" | "warning" | "danger" | "info" | "default" | "text" | "";
  /** 行内文字按钮样式（表格操作列用） */
  link?: boolean;
  /** 禁用 */
  disabled?: boolean;
  /** 危险项（下拉里红色） */
  danger?: boolean;
  /** 按钮级权限码；用户没有该权限时自动隐藏 */
  permission?: string;
  /** 点击回调（也同时 emit('select', action)） */
  onClick?: () => void;
  /** 原生 title 提示 */
  title?: string;
}
