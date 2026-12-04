/**
 * ★ ERP 模板改造点：
 *   上游这里是 POST /table/getList、/table/doEdit、/table/doDelete，
 *   数据由 mockjs 随机生成 999 条。mock 目录和 mockjs 依赖都已删除（且不允许装回来），
 *   因此改为**本地静态数据**：用纯 JS 生成一批本地记录，同样支持分页 / 搜索 / 编辑 / 删除。
 *
 *   数据字段与上游 mock 保持一致，行为用模块级变量保存 —— 多次调用之间状态可保持。
 */
import type { ApiResponse } from "@/types/api";

/** 表格行数据（字段与上游 mock 一致） */
export interface TableItem {
  uuid: string;
  id: string;
  title: string;
  status: "published" | "draft" | "deleted";
  author: string;
  datetime: string;
  pageViews: number;
  img: string;
  smallImg: string;
  switch: boolean;
  percent: number;
}

/** 分页查询参数 */
export interface TableListQuery {
  /** 标题模糊搜索 */
  title?: string;
  /** 页码，从 1 开始 */
  pageNo?: number;
  /** 每页条数 */
  pageSize?: number;
}

/* ------------------------------------------------------------------ *
 * 纯 JS 伪随机生成（替代 mockjs），固定种子保证每次刷新数据一致
 * ------------------------------------------------------------------ */

let seed = 20241204;

/** xorshift32 伪随机数生成器，返回 [0,1) */
function random(): number {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return ((seed >>> 0) % 100000) / 100000;
}

/** [min,max] 闭区间随机整数 */
function randomInt(min: number, max: number): number {
  return Math.floor(random() * (max - min + 1)) + min;
}

/** 从数组里随机取一项 */
function pick<T>(list: T[]): T {
  return list[randomInt(0, list.length - 1)];
}

const SURNAMES = [
  "赵", "钱", "孙", "李", "周", "吴", "郑", "王", "冯", "陈", "褚", "卫",
  "蒋", "沈", "韩", "杨", "朱", "秦", "尤", "许", "何", "吕", "施", "张",
];

const GIVEN_NAMES = [
  "伟", "芳", "娜", "秀英", "敏", "静", "丽", "强", "磊", "洋", "艳", "勇",
  "军", "杰", "娟", "涛", "明", "超", "秀兰", "霞", "平", "刚", "桂英", "建华",
];

const TITLE_WORDS = [
  "企业数字化转型的", "智能制造升级的", "供应链协同平台", "数据中台架构",
  "移动端体验优化", "云原生部署实践", "低代码平台建设", "全链路监控体系",
  "多租户架构设计", "灰度发布方案", "前端性能优化", "微服务拆分",
  "权限模型重构", "实时报表系统", "工作流引擎设计", "单点登录接入",
  "消息队列选型", "日志采集链路", "接口幂等治理", "慢查询优化",
  "前端组件库建设", "响应式布局适配", "国际化方案落地", "离线缓存策略",
];

const TITLE_SUFFIXES = [
  "最佳实践", "落地记录", "技术方案", "踩坑总结", "评审意见",
  "迭代计划", "度量指标", "复盘报告", "上线纪要", "验收标准",
];

const STATUS_LIST: TableItem["status"][] = ["published", "draft", "deleted"];

/** 生成日期字符串：2024-01-01 起的随机时间 */
function randomDate(): string {
  const start = new Date(2024, 0, 1).getTime();
  const offset = randomInt(0, 640) * 86400000 + randomInt(0, 86399) * 1000;
  const d = new Date(start + offset);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  );
}

/** 16 位十六进制随机串 */
function randomHex(length = 32): string {
  let out = "";
  const chars = "0123456789abcdef";
  for (let i = 0; i < length; i++) {
    out += chars[randomInt(0, chars.length - 1)];
  }
  return out;
}

/** 生成一条表格记录 */
function createItem(index: number): TableItem {
  return {
    uuid: randomHex(),
    id: String(index + 1),
    title: `${pick(TITLE_WORDS)}${pick(TITLE_SUFFIXES)}`,
    status: pick(STATUS_LIST),
    author: `${pick(SURNAMES)}${pick(GIVEN_NAMES)}`,
    datetime: randomDate(),
    pageViews: randomInt(300, 5000),
    img: `https://picsum.photos/200/200?random=${randomInt(1, 9999)}`,
    smallImg: `https://picsum.photos/40/40?random=${randomInt(1, 9999)}`,
    switch: randomInt(0, 1) === 1,
    percent: randomInt(80, 99),
  };
}

/** 本地数据表（模块级变量，编辑/删除的结果在多次调用之间保持） */
const TABLE_TOTAL = 48;
let tableList: TableItem[] = Array.from({ length: TABLE_TOTAL }, (_, i) =>
  createItem(i)
);

/* ------------------------------------------------------------------ *
 * 对外接口
 * ------------------------------------------------------------------ */

/**
 * 获取表格列表（本地静态数据，不发请求）
 * @param query 搜索 / 分页参数
 */
export async function getList(
  query: TableListQuery = {}
): Promise<ApiResponse<TableItem[]> & { totalCount: number }> {
  const { title = "", pageNo = 1, pageSize = 20 } = query;

  const filtered = title
    ? tableList.filter((item) => item.title.indexOf(title) >= 0)
    : tableList.slice();

  const start = Math.max(pageSize * (pageNo - 1), 0);
  const data = filtered.slice(start, start + pageSize);

  return {
    code: 200,
    msg: "success",
    data,
    totalCount: filtered.length,
  };
}

/**
 * 编辑一条记录（本地静态数据，不发请求）
 * @param data 含 id 的记录，或整条记录
 */
export async function doEdit(
  data: Partial<TableItem> & { id?: string | number }
): Promise<ApiResponse<null>> {
  const index = tableList.findIndex(
    (item) => String(item.id) === String(data.id)
  );
  if (index > -1) {
    tableList[index] = { ...tableList[index], ...data } as TableItem;
  }
  return { code: 200, msg: "保存成功", data: null };
}

/**
 * 删除一条记录（本地静态数据，不发请求）
 * @param data 含 id 的记录，或纯 id
 */
export async function doDelete(
  data: { id?: string | number } | string | number
): Promise<ApiResponse<null>> {
  const id = typeof data === "object" && data !== null ? data.id : data;
  const index = tableList.findIndex((item) => String(item.id) === String(id));
  if (index > -1) {
    tableList.splice(index, 1);
  }
  return { code: 200, msg: "删除成功", data: null };
}
