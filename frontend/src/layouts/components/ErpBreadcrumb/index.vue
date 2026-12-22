<template>
  <!--
    ★ 分隔符用 SVG 图标，不用 EP 默认的纯文本 ">"：
      EP 在没有 separator-icon 时渲染 <span class="el-breadcrumb__separator">{separator}</span>，
      默认色是 placeholder(#a8abb2) + font-weight:700 的极细字形，
      压在半透明玻璃顶栏(.erp-glass)上会被极光壁纸染色，看着像突兀的绿尖角。
  -->
  <el-breadcrumb class="breadcrumb-container" :separator-icon="separatorIcon">
    <!--
      ★ key 用 item.name，不能用 item.path：
        后端菜单驱动的路由是「父级 + 空路径子级」两层结构，
        两条 matched 记录的 path **完全相同**（父级 /profile，子级解析后也是 /profile），
        用 path 当 key 会报「[Vue warn]: Duplicate keys found during update: "/profile"」。
        路由 name 是唯一的（vue-router 要求），用它当 key 最稳。
    -->
    <el-breadcrumb-item v-for="item in list" :key="item.name">
      {{ item.meta.title }}
    </el-breadcrumb-item>
  </el-breadcrumb>
</template>

<script>
import { markRaw } from "vue";
import { ArrowRightBold } from "@element-plus/icons-vue";

export default {
  name: "ErpBreadcrumb",
  data() {
    return {
      list: this.getBreadcrumb(),
      // ★ markRaw：图标组件是普通对象，直接放进 data 会被深度响应化代理，
      //   渲染时 Vue 会警告「Component was made a reactive object」。
      //   用 ArrowRightBold（普通 ArrowRight 的描边只有 0.04em，14px 下细到看不见）。
      separatorIcon: markRaw(ArrowRightBold),
    };
  },
  watch: {
    $route() {
      this.list = this.getBreadcrumb();
    },
  },
  methods: {
    getBreadcrumb() {
      return this.$route.matched.filter((item) => item.name && item.meta.title);
    },
  },
};
</script>

<style lang="scss" scoped>
.breadcrumb-container {
  height: $base-nav-bar-height;
  font-size: $base-font-size-default;
  line-height: $base-nav-bar-height;

  :deep() {
    /*
     * ★ 分隔符：SVG 箭头图标 + 中性灰。
     *   颜色必须用中性灰，不能用主题色 —— 顶栏是浅色玻璃，
     *   主题色/浅灰会被极光壁纸染色，看着像突兀的绿尖角。
     *   --el-text-color-secondary(#909399) 比 EP 默认的 placeholder(#a8abb2) 深一档，
     *   在玻璃上清晰，又不会跟两侧正文(#606266)抢戏。
     *
     *   ⚠️ 必须把 svg 的尺寸/内边距一起覆盖掉：
     *   ErpNav 里有 `:deep() { svg { width:1.2em; height:1.2em; padding:6px;
     *   color:rgba(0,0,0,.7) } }` —— ErpNav 是面包屑的父级，:deep() 会穿透到
     *   面包屑里的每一个后代 svg。它那 6px padding 会把图标的内容区压到只剩
     *   4.8px（图标缩成一个小点），color 又被改成半透明黑（在小尺寸下就成尖角）。
     *   这里用更高优先级把它们逐条顶回 EP 的默认行为。
     *
     *   ⚠️ 只调 color / font-size / margin / font-weight / svg 尺寸，
     *      绝对不要写 background —— 会把 .erp-glass 的玻璃底色顶掉。
     */
    .el-breadcrumb__separator.el-icon {
      font-size: 16px;
      color: var(--el-text-color-secondary);
      margin: 0 8px;
      font-weight: 400;

      svg {
        width: 1em;
        height: 1em;
        padding: 0;
        border-radius: 0;
        color: inherit;
        fill: currentColor !important;

        &:hover {
          background: transparent;
          transform: none;
        }
      }
    }

    .el-breadcrumb__item {
      .el-breadcrumb__inner {
        a {
          display: flex;
          float: left;
          font-weight: normal;
          color: #515a6e;

          i {
            margin-right: 3px;
          }
        }
      }

      &:last-child {
        .el-breadcrumb__inner {
          a {
            color: #999;
          }
        }
      }
    }
  }
}
</style>
