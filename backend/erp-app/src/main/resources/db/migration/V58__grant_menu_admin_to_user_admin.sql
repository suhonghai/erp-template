-- ★ 把「菜单管理」菜单授权给内置 USER_ADMIN 角色
--
-- 背景：V57 补上了「菜单管理」这条菜单和 system:menu:* 权限码，
-- 并把权限码授给了 USER_ADMIN —— 但**漏了把菜单本身写进 sys_role_menu**。
--
-- 结果：/api/v1/auth/menu 是按 sys_role_menu 过滤的（SUPER_ADMIN 走全量分支），
-- 所以 USER_ADMIN 虽然拿到了 system:menu:list 权限码，
-- 侧边栏里却看不到「菜单管理」入口 —— 权限给了但菜单没授权，等于没给。
--
-- 这里补上菜单授权，让「有权限码 → 也能在菜单里进���」这条链完整。

INSERT INTO sys_role_menu (role_id, menu_id)
SELECT r.id, m.id
FROM role r, sys_menu m
WHERE r.code = 'USER_ADMIN'
  AND m.path = '/system/menu'
  AND NOT EXISTS (
      SELECT 1 FROM sys_role_menu rm
      WHERE rm.role_id = r.id AND rm.menu_id = m.id
  );

-- 顺带把「组件示例」「偏好设置」「个人中心」这三个 WorkBuddy 新增的顶级目录
-- 也授给 USER_ADMIN —— 它们在 V56 种子里，但没有 sys_role_menu 记录，
-- 非超管账号会看不到这三个菜单。
INSERT INTO sys_role_menu (role_id, menu_id)
SELECT r.id, m.id
FROM role r, sys_menu m
WHERE r.code = 'USER_ADMIN'
  AND m.path IN ('/components', '/settings', '/profile')
  AND m.menu_type = 'M'
  AND NOT EXISTS (
      SELECT 1 FROM sys_role_menu rm
      WHERE rm.role_id = r.id AND rm.menu_id = m.id
  );
