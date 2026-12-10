import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import path from "node:path";
import dayjs from "dayjs";
import setting from "./src/config/setting.config";

const root = path.resolve(__dirname);
const srcDir = path.join(root, "src");
const stylesDir = path.join(srcDir, "styles");

const appTitle = (setting as any).title || "ERP 管理后台";
const appAuthor = "ERP Template";
const devPort = Number((setting as any).devPort) || 9527;
const outputDir = (setting as any).outputDir || "dist";
const assetsDir = (setting as any).assetsDir || "static";

/**
 * Rspack → Vite 迁移说明：
 * 1. 原 rspack.config.js 里所有 `process.env.*` 常量改由 Vite 的 `define` 注入；
 * 2. 原 sass-loader 的 additionalData（自动注入全局变量）改为
 *    `css.preprocessorOptions.scss.additionalData`（Vite 支持函数形式，
 *    可拿到当前文件名，用来把 variables.scss 自身排除掉）；
 * 3. 原 devServer.proxy（数组 + context）改为 Vite 的对象写法；
 * 4. 原 output.publicPath = ""（相对路径）→ 生产环境 `base: "./"`。
 */
export default defineConfig(({ command, mode: viteMode }) => {
  const isProd = command === "build";
  const mode = isProd ? "production" : "development";
  const base = isProd ? "./" : "/";
  const updateTime = dayjs().format("YYYY-MM-DD HH:mm:ss");
  // ★ ERP 模板改造点：本模板默认不启用 mock（前端连真后端）
  const mockEnable = process.env.VUE_APP_MOCK_ENABLE || "false";

  return {
    root,
    base,
    plugins: [
      vue({
        template: {
          // 保持与 rspack.config.js 一致：ion-xxx 视为自定义元素
          isCustomElement: (tag) => tag.startsWith("ion-"),
        },
      }),
    ],
    resolve: {
      alias: [
        { find: "@", replacement: srcDir },
        // ★ "layouts" 指向前端根目录的 layouts/（布局定制机制）
        //   原来靠 package.json 的 "layouts": "file:layouts" 本地依赖，
        //   但那会让 pnpm 把它**复制**进 node_modules —— 源码改了不生效，
        //   构建读到的是旧副本。改成别名，源码即唯一事实来源。
        { find: "layouts", replacement: path.resolve(root, "layouts") },
        // 兼容原项目里 webpack 风格的 url("~@/assets/...") 写法
        { find: "~@", replacement: srcDir },
        { find: "vue$", replacement: "vue/dist/vue.esm-bundler.js" },
        { find: /^path$/, replacement: "path-browserify" },
        /**
         * ★★ 仅测试模式：把裸模块名 "xlsx" 指到 Excel 兼容层 ★★
         *
         *   背景：Excel 库已从 SheetJS(`xlsx`) 换成 `exceljs`（两个 HIGH 级 CVE：
         *   CVE-2023-30533 Prototype Pollution、CVE-2024-22363 ReDoS，
         *   而 npm registry 上的 xlsx 最新版就是有漏洞的 0.18.5）。
         *   实现层现在走 `src/utils/xlsx-compat.ts`（exceljs 复刻的最小子集）。
         *
         *   而**受保护的历史测试**里还写着 `vi.mock("xlsx", ...)`，
         *   这条别名让那个 mock 仍然能拦到实现 —— 测试文件是只读的，不能改。
         *   只在测试模式生效，生产构建里不存在这个别名。
         */
        ...(viteMode === "test" || process.env.VITEST
          ? [
              {
                find: /^xlsx$/,
                replacement: path.join(srcDir, "utils/xlsx-compat.ts"),
              },
            ]
          : []),
      ],
      // ★ TypeScript 改造点：加上 .ts，否则无扩展名的 TS import（如 @/api/system）解析不到
      extensions: [".js", ".ts", ".vue", ".json"],
    },
    define: {
      __VUE_OPTIONS_API__: JSON.stringify(true),
      __VUE_PROD_DEVTOOLS__: JSON.stringify(!isProd),
      __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: JSON.stringify(false),
      "process.env.NODE_ENV": JSON.stringify(mode),
      "process.env.BASE_URL": JSON.stringify(base),
      "process.env.VUE_APP_TITLE": JSON.stringify(appTitle),
      "process.env.VUE_APP_MOCK_ENABLE": JSON.stringify(mockEnable),
      "process.env.VUE_APP_AUTHOR": JSON.stringify(appAuthor),
      "process.env.VUE_APP_UPDATE_TIME": JSON.stringify(updateTime),
      // 供 index.html 里的 %VUE_APP_TITLE% / %VUE_APP_AUTHOR% 占位符使用
      "import.meta.env.VUE_APP_TITLE": JSON.stringify(appTitle),
      "import.meta.env.VUE_APP_AUTHOR": JSON.stringify(appAuthor),
    },
    css: {
      preprocessorOptions: {
        scss: {
          quietDeps: true,
          includePaths: [stylesDir],
          // 等价于原 sass-loader 的 additionalData：
          // 每个 scss 文件顶部自动注入全局变量；
          // 但 variables.scss 自身不能注入自己，否则 sass 循环引用报错。
          additionalData: (source: string, filename: string) => {
            const file = filename.split("?")[0];
            if (file.endsWith(path.join("styles", "variables.scss"))) return source;
            return `@import "@/styles/variables.scss";\n${source}`;
          },
        },
      },
    },
    server: {
      port: devPort,
      strictPort: false,
      // 不自动打开浏览器，避免抢前台焦点
      open: false,
      // ★ ERP 模板改造点：开发期把 /api 代理到真实后端，
      //   生产期由 nginx 反代，两边请求路径完全一致（都是 /api 同源）。
      //   后端地址可用环境变量 ERP_API_BASE_URL 覆盖，默认 http://localhost:8090
      //   （与后端 application.yml 的 server.port 一致；★ 8080 常被别的服务占用，本项目统一避开）。
      proxy: {
        "/api": {
          target: process.env.ERP_API_BASE_URL || "http://localhost:8090",
          changeOrigin: true,
          // 后端用 Session Cookie 鉴权，代理时不能吞掉
          ws: true,
        },
      },
    },
    preview: {
      port: devPort,
    },
    build: {
      outDir: outputDir,
      assetsDir,
      // 原 rspack performance.maxAssetSize = 1MB，这里放宽避免刷屏
      chunkSizeWarningLimit: 3000,
      rollupOptions: {
        output: {
          // 与原 rspack 的 js/[name].[contenthash:8].js 保持一致的命名风格
          entryFileNames: "js/[name].[hash:8].js",
          chunkFileNames: "js/[name].[hash:8].js",
          assetFileNames: `${assetsDir}/[name].[hash:8][extname]`,
        },
      },
    },
  };
});
