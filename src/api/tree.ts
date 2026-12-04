/**
 * ★ ERP 模板改造点：
 *   上游这里是 POST /tree/list，走 mock 服务返回一棵固定的三级树。
 *   mock 目录已随演示页一起删除，因此改为**本地静态数据**：直接内置上游那份树结构，不发任何请求。
 *
 *   数据来源：上游 commit 13637f5 的 mock/controller/tree.js
 */
import type { ApiResponse } from "@/types/api";

/** 树节点 */
export interface TreeNode {
  id: string;
  parentId: string;
  name: string;
  title: string;
  text: string;
  value: string;
  rank: number;
  children: TreeNode[];
}

/** 上游 mock 的静态树结构（原样保留） */
export const TREE_LIST: TreeNode[] = [
  {
    id: "1",
    parentId: "0",
    name: "root",
    title: "root",
    text: "root",
    value: "1",
    rank: 1,
    children: [
      {
        id: "32816b88ff72423f960e7d492a386131",
        parentId: "1",
        name: "一级",
        title: "一级",
        text: "一级",
        value: "32816b88ff72423f960e7d492a386131",
        rank: 2,
        children: [
          {
            id: "9e11afc35d55475fb0bd3164b9684cbe",
            parentId: "32816b88ff72423f960e7d492a386131",
            name: "二级",
            title: "二级",
            text: "二级",
            value: "9e11afc35d55475fb0bd3164b9684cbe",
            rank: 3,
            children: [
              {
                id: "4cc1b04635e4444292526c5391699077",
                parentId: "9e11afc35d55475fb0bd3164b9684cbe",
                name: "三级",
                title: "三级",
                text: "三级",
                value: "4cc1b04635e4444292526c5391699077",
                rank: 4,
                children: [],
              },
            ],
          },
        ],
      },
    ],
  },
];

/**
 * 获取树形数据（本地静态数据，不发请求）
 * @returns 树结构数组
 */
export async function getTreeList(): Promise<ApiResponse<TreeNode[]>> {
  // 深拷贝，避免调用方修改污染源数据
  return {
    code: 200,
    msg: "success",
    data: JSON.parse(JSON.stringify(TREE_LIST)),
  };
}
