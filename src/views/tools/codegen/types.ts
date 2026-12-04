/**
 * ★ 代码生成器 —— 类型定义
 *
 *   生成器的输入是「一张表的结构定义」，输出是一套 CRUD 代码骨架。
 */

/** 支持的字段类型 */
export type CodegenFieldType =
  | "string"
  | "int"
  | "long"
  | "decimal"
  | "date"
  | "datetime"
  | "bool"
  | "enum";

/** 字段类型下拉的可选项 */
export const FIELD_TYPES: Array<{ label: string; value: CodegenFieldType }> = [
  { label: "字符串 string", value: "string" },
  { label: "整数 int", value: "int" },
  { label: "长整型 long", value: "long" },
  { label: "小数 decimal", value: "decimal" },
  { label: "日期 date", value: "date" },
  { label: "时间 datetime", value: "datetime" },
  { label: "布尔 bool", value: "bool" },
  { label: "枚举 enum", value: "enum" },
];

/** 单个字段定义 */
export interface CodegenField {
  /** 属性名（camelCase），对应 Java 字段 / TS 属性 / 接口参数名 */
  name: string;
  /** 数据库列名（snake_case） */
  column: string;
  /** 字段类型 */
  type: CodegenFieldType;
  /** 是否必填 */
  required: boolean;
  /** 中文名 */
  label: string;
  /** 是否出现在列表列 */
  inList: boolean;
  /** 是否出现在表单项 */
  inForm: boolean;
}

/** 生成器的整体输入 */
export interface CodegenModel {
  /** 模块名（小写），用于包名后缀、接口路径、前端目录名 */
  module: string;
  /** 中文名，如「销售订单」 */
  title: string;
  /** 实体名（PascalCase），如 SalesOrder */
  entity: string;
  /** 表名（snake_case），如 sys_sales_order */
  table: string;
  /** 所属菜单目录，如「销售管理」 */
  menuDir: string;
  /** 迁移文件序号，如 74 */
  version: number;
  /** 字段列表 */
  fields: CodegenField[];
}

/** 生成出来的单个文件 */
export interface GeneratedFile {
  /** 展示用的文件名 */
  name: string;
  /** 目标路径（提示用户放到哪个文件） */
  path: string;
  /** 文件内容 */
  content: string;
}

/** 生成结果的一个 tab */
export interface GeneratedTab {
  /** tab key */
  key: string;
  /** tab 标题 */
  label: string;
  /** 该 tab 下的文件 */
  files: GeneratedFile[];
}

/** 新建一个空字段 */
export const createField = (): CodegenField => ({
  name: "",
  column: "",
  type: "string",
  required: false,
  label: "",
  inList: true,
  inForm: true,
});
