<template>
  <div :class="'logo-container-' + layout">
    <router-link to="/">
      <!-- 这里是logo变更的位置：彩色磨砂玻璃立方体，透明底 PNG -->
      <img
        v-if="logo"
        alt="logo"
        class="logo"
        src="@/assets/logo.png"
      />
      <span
        :class="{ 'hidden-xs-only': layout === 'horizontal' }"
        :title="title"
        class="title"
      >
        {{ title }}
      </span>
    </router-link>
  </div>
</template>
<script>
// ★ ERP 模板改造点：Vuex → Pinia（Options API 组件用 setup() 取出 store 实例）
import { useSettingsStore } from "@/stores/settings";

export default {
  name: "ErpLogo",
  setup() {
    const settingsStore = useSettingsStore();
    return { settingsStore };
  },
  data() {
    return {
      title: this.$baseTitle,
    };
  },
  computed: {
    logo() {
      return this.settingsStore.logo;
    },
    layout() {
      return this.settingsStore.layout;
    },
  },
};
</script>
<style lang="scss" scoped>
@mixin container {
  position: relative;
  height: $base-top-bar-height;
  overflow: hidden;
  line-height: $base-top-bar-height;
  background: $base-menu-background;
}

@mixin logo {
  display: inline-block;
  width: 34px;
  height: 34px;
  margin-right: 3px;
  /* ★ logo 已改为彩色透明底 PNG，不再需要 color/fill 单色填充 */
  object-fit: contain;
  vertical-align: middle;
}

@mixin title {
  display: inline-block;
  overflow: hidden;
  font-size: 20px;
  line-height: 55px;
  color: $base-title-color;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: middle;
}

.logo-container-horizontal {
  @include container;

  .logo {
    @include logo;
  }

  .title {
    @include title;
  }
}

.logo-container-vertical {
  @include container;

  height: $base-logo-height;
  line-height: $base-logo-height;
  text-align: center;

  /* ★ 纵向布局的侧边栏是浅色玻璃 —— 彩色 logo 在浅底上本身就可读，
     不需要再覆盖 color/fill。 */
  .logo {
    @include logo;
  }

  .title {
    @include title;

    color: var(--erp-side-ink-strong);
    font-weight: 600;
    max-width: calc(#{$base-left-menu-width} - 60px);
  }
}
</style>
