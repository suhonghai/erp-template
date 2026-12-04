/**
 * v-permissions —— 按钮级权限指令
 *
 * 用法：
 *   v-permissions="'system:user:create'"                           // 单个权限码
 *   v-permissions="['system:user:update', 'system:user:create']"   // 有任意一个即可
 *   v-permissions.all="['system:user:update', 'system:user:create']" // 必须全有
 *   v-permissions.disable="'system:user:delete'"                   // 无权限时禁用而不是移除
 *
 * 权限来源：`useUserStore().permissions`
 *   = 角色派生标识（admin / user…）+ 后端 /auth/me 下发的 RBAC 权限码
 *   （如 system:user:create、masterdata:product:list）。
 *
 * ★ 为什么用 mounted 而不是 inserted：
 *   `inserted` 是 Vue 2 的钩子，Vue 3 只认 mounted / updated，写 inserted 等于**永远不生效**。
 *   权限在路由守卫里已经 await 拉取完毕，首屏渲染时 store 里已有值。
 */
import { useUserStore } from "@/stores/user";

/** 当前用户拥有的全部权限标识 */
function ownedPermissions() {
  const userStore = useUserStore();
  return new Set([
    ...(userStore.permissions || []),
    ...(userStore.permissionCodes || []),
  ]);
}

function normalize(value) {
  if (!value) return [];
  return Array.isArray(value) ? value.filter(Boolean) : [value].filter(Boolean);
}

function apply(el, binding) {
  const required = normalize(binding.value);
  // 没写权限要求 → 不做限制
  if (required.length === 0) return;

  const owned = ownedPermissions();
  const pass = binding.modifiers.all
    ? required.every((code) => owned.has(code))
    : required.some((code) => owned.has(code));

  if (pass) {
    if (binding.modifiers.disable) {
      el.removeAttribute("disabled");
      el.classList.remove("is-disabled");
      el.style.pointerEvents = "";
      el.style.opacity = "";
      el.removeAttribute("title");
    }
    return;
  }

  if (binding.modifiers.disable) {
    // 保留按钮但置灰并说明原因 —— 比直接消失更容易让人看懂权限模型
    el.setAttribute("disabled", "disabled");
    el.classList.add("is-disabled");
    el.style.pointerEvents = "none";
    el.style.opacity = "0.45";
    if (!el.getAttribute("title")) {
      el.setAttribute("title", "没有权限：" + required.join(" / "));
    }
    return;
  }

  if (el.parentNode) el.parentNode.removeChild(el);
}

export default {
  mounted(el, binding) {
    apply(el, binding);
  },
  updated(el, binding) {
    apply(el, binding);
  },
};
