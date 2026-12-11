<template>
  <ul class="gm-list">
    <template v-for="(item, index) in items" :key="item.key || `divider-${index}`">
      <!-- 分隔线：上下各留 2px（留 8px 会露出弹窗底色，像凭空多了一个空输入框） -->
      <li v-if="item.type === 'divider'" class="gm-divider" role="separator" />
      <li
        v-else
        class="gm-item"
        :class="{
          'is-danger': item.danger,
          'is-active': item.active,
          'is-disabled': item.disabled,
        }"
        role="menuitem"
        :aria-disabled="item.disabled ? 'true' : 'false'"
        @click="handleClick(item)"
      >
        <el-icon v-if="item.icon" class="gm-icon">
          <component :is="item.icon" />
        </el-icon>
        <span class="gm-label">{{ item.label }}</span>
      </li>
    </template>
  </ul>
</template>

<script setup>
/**
 * GlassMenuList —— 玻璃浮层里的菜单列表
 *
 * items: Array<{
 *   key?: string,
 *   label?: string,
 *   icon?: Component,     // Element Plus 图标组件
 *   type?: 'divider',     // 传 'divider' 表示分隔线
 *   danger?: boolean,     // 危险项（如「退出登录」）
 *   active?: boolean,     // 选中态
 *   disabled?: boolean,
 * }>
 *
 * Emits: select(item)
 */
const props = defineProps({
  items: { type: Array, default: () => [] },
});

const emit = defineEmits(["select"]);

const handleClick = (item) => {
  if (item.disabled) return;
  emit("select", item);
};
</script>

<style lang="scss" scoped>
.gm-list {
  margin: 0;
  padding: 6px;
  list-style: none;
  display: flex;
  flex-direction: column;
}

.gm-item {
  display: flex;
  align-items: center;
  gap: 8px;
  box-sizing: border-box;
  /* 撑满菜单宽度 → 高亮背景左右也铺到头 */
  width: 100%;
  min-height: 40px;
  /* 1.4 而不是 1：中文在 1em 行盒里会顶到行盒边缘 */
  line-height: 1.4;
  padding: 0 12px;
  border-radius: 10px;
  color: #232a3d;
  font-size: 14px;
  cursor: pointer;
  user-select: none;
  transition: background-color 0.18s ease, color 0.18s ease;

  .gm-icon {
    font-size: 16px;
    color: inherit;
  }

  .gm-label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &:hover,
  &:focus-visible {
    /* 品牌色跟着主题走（--el-color-primary 由 applyPrimaryColor 实时改写）。
     * ★ 但文字用深墨而不是品牌色 —— 品牌色字压在品牌色浅底上，
     *   绿色/金色主题下对比度根本不够（用户截图里"个人中心"糊成一团）。 */
    background-color: rgba(var(--el-color-primary-rgb), 0.12);
    color: #141a29;
    outline: none;
  }

  &.is-active {
    background-color: var(--erp-side-active-bg);
    color: #ffffff;
    font-weight: 600;
    box-shadow: 0 6px 16px var(--erp-side-active-glow);
  }

  &.is-danger {
    /* ★ Element 的 #f56c6c 在白底上对比度只有 ~3:1，14px 文字不够读；
     *   压深一档到 ~4.6:1，视觉上仍是危险色但看得清。 */
    color: #d43a3a;
  }

  /* 退出登录 hover 时保持红色，别被主题色盖掉 */
  &.is-danger:hover,
  &.is-danger:focus-visible {
    color: #d43a3a;
    background-color: rgba(212, 58, 58, 0.12);
  }

  &.is-disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.gm-divider {
  height: 1px;
  margin: 2px 12px;
  background: rgba(38, 51, 84, 0.08);
  list-style: none;
}

/*
 * ★ 手机 / 平板（≤1023）：菜单项的可点范围撑到 ≥44px
 *
 *   电脑上 40px 没问题（鼠标精确），手机上 40px 偏小，
 *   手指点不准 —— 这里只加高，不改配色和排版。
 */
@media (max-width: 1023px) {
  .gm-item {
    min-height: 44px;
  }
}
</style>
