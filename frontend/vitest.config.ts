/**
 * ★ Vitest 测试配置
 *
 *   设计原则：**复用 vite.config.ts**（别名、define、vue 插件全部一致），
 *   避免两套配置漂移 —— 比如 vite 里 alias 改了、vitest 里忘了改，
 *   测试全绿但线上跑不起来。
 *
 *   注意：本项目**故意不引入** `vitest.config.ts` 里再写一份 alias 的做法，
 *   而是直接调用 vite.config.ts 导出的配置函数。
 */
import { defineConfig } from "vitest/config";
import viteConfigFactory from "./vite.config";
import path from "node:path";

const root = path.resolve(__dirname);

// vite.config.ts 导出的是 `defineConfig(({command}) => {...})`，
// 这里按 vitest 的运行模式把它求值成普通对象。
const baseConfig =
  typeof viteConfigFactory === "function"
    ? (viteConfigFactory as any)({
        command: "serve",
        mode: "test",
      })
    : viteConfigFactory;

export default defineConfig({
  ...baseConfig,
  // 测试里不需要产物目录，指向独立目录避免与别人的 dist 冲突
  build: {
    ...(baseConfig.build || {}),
    outDir: "dist-check-test",
    emptyOutDir: true,
  },
  test: {
    // Element Plus / el-table / el-date-picker 都需要 DOM
    environment: "jsdom",
    // 允许在测试里直接用 describe/it/expect，不用逐个 import
    globals: true,
    // 每个测试文件跑之前的环境准备
    setupFiles: ["./src/test/setup.ts"],
    // 只收集 src 下的测试
    include: ["src/**/*.{test,spec}.{ts,tsx,js}"],
    exclude: ["node_modules/**", "dist/**", "dist-check-test/**", "coverage/**"],
    // 单个测试文件超时（默认 5s 对首屏级 import 链偏紧）
    testTimeout: 20000,
    hookTimeout: 20000,
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov", "json-summary"],
      reportsDirectory: "./coverage",
      include: ["src/**/*.{ts,vue}"],
      exclude: [
        "src/**/*.d.ts",
        "src/test/**",
        "src/main.ts",
        "src/env.d.ts",
        "src/types/**",
        // 纯常量/副作用入口，跑不出有意义的覆盖率
        "src/plugins/**",
        "src/config/**",
      ],
      // 未被测试覆盖到的文件也列出来，方便看「哪些文件根本没测」
      all: true,
    },
  },
});
