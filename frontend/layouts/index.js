/**
 * @description 项目元信息（构建期 / 启动时打印用）
 *
 * ★ Vite 迁移改造点：
 *   本地包改为 ESM（package.json 里加了 "type": "module"），
 *   否则 Vite / Rollup 会把 CommonJS 的具名导出当不出来
 *   （`import { printProjectInfo } from 'layouts'` 会报
 *   "does not provide an export named 'printProjectInfo'"）。
 */

import chalk from "chalk";

const projectName = "ERP 模板";
const projectDesc = "企业资源管理系统模板 —— Spring Boot + PostgreSQL + Redis / Vue 3 + Element Plus";

/**
 * @description 在控制台打印项目信息
 */
export function printProjectInfo() {
  chalk.green(`> ${projectName} —— ${projectDesc}`);
  chalk.green(`> 后端 Spring Boot 多模块 / 前端 Vue 3 + Pinia + Element Plus`);
  chalk.green("\n");
}

export { projectName, projectDesc };

export default { projectName, projectDesc, printProjectInfo };
