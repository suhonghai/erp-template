/**
 * @description Vue Admin Better 项目配置
 *
 * ★ Vite 迁移改造点：
 *   本地包改为 ESM（package.json 里加了 "type": "module"），
 *   否则 Vite / Rollup 会把 CommonJS 的具名导出当不出来
 *   （`import { donationConsole } from 'layouts'` 会报
 *   "does not provide an export named 'donationConsole'"）。
 */

import chalk from "chalk";

const webpackBarName = "vue-admin-better";
const webpackBanner =
  " build: vue-admin-better \n vue-admin-better.com \n https://gitee.com/chu1204505056/vue-admin-better \n time: ";

/**
 * @description 在控制台打印项目信息
 */
export function donationConsole() {
  chalk.green(
    `> 欢迎使用vue-admin-better，github开源地址：https://github.com/zxwk1998/vue-admin-better`
  );
  chalk.green(
    `> 欢迎使用vue-admin-better，码云开源地址：https://gitee.com/chu1204505056/vue-admin-better`
  );

  chalk.green(`> pro版演示地址：http://vuejs-core.cn/admin-pro`);

  chalk.green(`> plus版演示地址：http://vuejs-core.cn/admin-plus`);

  chalk.green(`> shop版演示地址：http://vuejs-core.cn/shop-vite`);

  chalk.green(
    `> 找好工作就到【好工作就业参考网】查看就业避坑指南：https://job.vuejs-core.cn/`
  );

  chalk.green(
    `> 使用中出现任何问题可加QQ群反馈，获取基础版、文档，请我们喝杯咖啡（如若情况不允许，请勿勉强）：https://gitee.com/chu1204505056/vue-admin-better#-%E5%89%8D%E7%AB%AF%E8%AE%A8%E8%AE%BA-qq-%E7%BE%A4`
  );

  chalk.green(`> 如果您不希望显示以上信息，可在config中配置关闭`);
  chalk.green("\n");
}

export { webpackBarName, webpackBanner };

export default { webpackBarName, webpackBanner, donationConsole };
