<template>
  <el-breadcrumb class="breadcrumb-container" separator=">">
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
export default {
  name: "ErpBreadcrumb",
  data() {
    return {
      list: this.getBreadcrumb(),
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
