/**
 * 全局 API 类型定义。
 *
 * 前后端约定的统一响应体结构（后端 Spring Boot）：
 *   { code: number, msg: string, data: T }
 * 前端 request.js 的响应拦截器已经按这个结构做了 code 校验。
 */

/** 统一响应体 */
export interface ApiResponse<T = any> {
  /** 业务状态码，200 / 0 表示成功 */
  code: number;
  /** 提示信息 */
  msg?: string;
  /** 业务数据 */
  data: T;
}

/**
 * 统一分页响应体（对应 Spring Data 的 Page 结构）。
 *
 * 后端分页页码从 0 开始，前端 el-pagination 从 1 开始，
 * 换算逻辑集中在 src/api/system.ts 的 toPageParams 里。
 */
export interface PageResponse<T = any> {
  /** 当前页的数据列表 */
  content: T[];
  /** 总条数 */
  totalElements: number;
  /** 总页数 */
  totalPages: number;
  /** 当前页码（0-based） */
  number: number;
  /** 每页条数 */
  size: number;
  /** 是否第一页 */
  first: boolean;
  /** 是否最后一页 */
  last: boolean;
  /** 是否为空 */
  empty: boolean;
  /** 后端可能返回的排序字段 */
  sort?: Record<string, string>;
}

/** 分页查询参数（1-based 页码，前端用） */
export interface PageQuery {
  page?: number;
  size?: number;
  [key: string]: any;
}
