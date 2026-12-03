#!/usr/bin/env node

// 禁用弃用警告
process.noDeprecation = true;

const { rspack } = require("@rspack/core");
const path = require("path");
const fs = require("fs");
// 引入layouts中的donationConsole函数
const { donationConsole } = require("./layouts");

// 在命令行控制台打印信息
donationConsole();

const configPath = path.resolve(__dirname, "rspack.config.js");
const config = require(configPath);
const mode = process.argv[2] === "build" ? "production" : "development";

// 增强环境变量设置，确保所有编译阶段都使用相同的NODE_ENV值
process.env.NODE_ENV = mode;
// 设置webpack特定的环境变量，以避免冲突
process.env.WEBPACK_ENV = mode;
process.env.BABEL_ENV = mode;
// ★ ERP 模板改造点：不再强制开启 mock —— 本模板前后端连真后端，
//   开发期走 dev-server proxy（/api → 后端），生产期走 nginx 反代。
process.env.VUE_APP_MOCK_ENABLE = process.env.VUE_APP_MOCK_ENABLE || "false";
console.log("设置环境变量 NODE_ENV =", process.env.NODE_ENV);
console.log(
  "设置环境变量 VUE_APP_MOCK_ENABLE =",
  process.env.VUE_APP_MOCK_ENABLE
);

// 读取配置
config.mode = mode;

if (mode === "production") {
  // 生产环境配置
  console.log("正在极速打包中，预计用时3秒，请稍后...");

  // 生产环境下增加额外配置
  config.optimization = {
    ...config.optimization,
    moduleIds: "deterministic", // 稳定的模块ID以优化长期缓存
    chunkIds: "deterministic", // 稳定的chunk ID以优化长期缓存
    removeEmptyChunks: true, // 移除空的chunks
  };

  rspack(config).run((err, stats) => {
    if (err) {
      console.error(err.stack || err);
      if (err.details) {
        console.error(err.details);
      }
      process.exit(1);
      return;
    }

    const info = stats.toJson();

    if (stats.hasErrors()) {
      console.error(info.errors);
    }

    if (stats.hasWarnings()) {
      console.warn(info.warnings);
    }

    console.log(
      stats.toString({
        colors: true,
        modules: false,
        children: false,
        chunks: false,
        chunkModules: false,
      })
    );
  });
} else {
  // 开发环境配置
  try {
    // 尝试使用rspack的dev server
    const { RspackDevServer } = require("@rspack/dev-server");

    const compiler = rspack(config);

    // 使用rspack.config.js中的所有devServer配置
    const devServerOptions = config.devServer || {};

    // ★ ERP 模板改造点：
    //   上游项目在这里兜底挂载 express 风格的 mock server，
    //   但 Rspack 2.x 的 dev-server 已不是 express，会抛
    //   「app[mock.type] is not a function」导致 dev server 起不来。
    //   本模板**不用 mock**：前后端连真后端 —— 开发期走 dev-server 的 proxy
    //   （/api → 后端），生产期走 nginx 反代，两边请求路径完全一致。
    //   需要 mock 时显式设 VUE_APP_MOCK_ENABLE=true 并自行适配 mock/index.js。
    if (!devServerOptions.setupMiddlewares) {
      devServerOptions.setupMiddlewares = (middlewares) => middlewares;
    }

    const server = new RspackDevServer(devServerOptions, compiler);

    server.start().catch((err) => {
      console.error("启动RspackDevServer失败:", err);
    });
  } catch (error) {
    console.error(
      "加载@rspack/dev-server失败，尝试使用webpack-dev-server:",
      error
    );

    // 如果rspack dev server失败，尝试回退到webpack
    try {
      const webpack = require("webpack");
      const WebpackDevServer = require("webpack-dev-server");

      const webpackConfig = {
        ...config,
        // 添加webpack特定配置
        mode: config.mode,
      };

      const compiler = webpack(webpackConfig);
      const devServerOptions = config.devServer || {};

      // 不再检查环境变量，始终启用mock
      const originalBefore = devServerOptions.before;
      devServerOptions.before = (app, server) => {
        if (originalBefore) {
          originalBefore(app, server);
        }
        const mockServer = require("./mock/index");
        mockServer(app);
      };

      const server = new WebpackDevServer(devServerOptions, compiler);

      server.start().catch((err) => {
        console.error("启动WebpackDevServer失败:", err);
      });
    } catch (webpackError) {
      console.error("回退到webpack-dev-server也失败:", webpackError);
      process.exit(1);
    }
  }
}
