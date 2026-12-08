/**
 * ★ ERP 通用组件的共享类型定义
 *
 *   CrudTable / SearchForm 的列定义、查询字段定义在这里集中定义，
 *   组件与业务页面（views/system/**）都从这里引入 —— 保证
 *   「组件声明的类型」和「页面传的数据」是同一份契约。
 *
 *   ★ 纯类型文件，不含任何运行时逻辑。
 */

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
  width?: number | string;
  minWidth?: number | string;
  align?: "left" | "center" | "right";
  fixed?: boolean | string;
  sortable?: boolean | string;
  /** 内置渲染方式：status（状态标签）/ index（序号），其余走纯文本 */
  render?: "status" | "index" | string;
  /** 自定义插槽名，默认 `col-${prop}` */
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
