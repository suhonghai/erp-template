-- ★ 补回「个人中心」菜单记录（但不在侧边栏显示）
--
-- 背景：V77 按要求把「个人中心」的**菜单记录**删了（用户不想让它占侧边栏位置），
--   页面代码保留（src/views/profile/）。
--
-- 但菜单现在是**后端驱动**的：前端路由由 GET /api/v1/auth/menu 下发的菜单树生成，
-- 菜单里没有这条 → 路由不会注册 → 从头像下拉点「个人中心」直接 404。
--
-- 为什么不用 visible=false：
--   前端转换菜单时 `if (!isVisibleFlag(node.visible)) return` 会把这类菜单**整个跳过**，
--   路由照样不会注册。所以这里 visible 保持 true（菜单管理里看得见、能随时启用禁用），
--   由前端在 buildMenuMeta 里给它补 `meta.hidden = true`，侧边栏就不显示了。
--
-- 错误页（/error）同理，但它的 404 页面由静态路由 /404 提供，不依赖菜单，无需处理。

INSERT INTO sys_menu (parent_id, menu_name, menu_type, path, component, icon,
                      permission_code, order_num, visible, status, builtin)
SELECT NULL, '个人中心', 'C', '/profile', 'profile/index', 'user',
       NULL, 90, TRUE, '1', TRUE
WHERE NOT EXISTS (SELECT 1 FROM sys_menu WHERE path = '/profile');

-- 授给内置 USER_ADMIN（超级管理员本来就走全量分支，但保持一致）
INSERT INTO sys_role_menu (role_id, menu_id)
SELECT r.id, m.id
FROM role r, sys_menu m
WHERE r.code = 'USER_ADMIN' AND m.path = '/profile'
  AND NOT EXISTS (
      SELECT 1 FROM sys_role_menu rm WHERE rm.role_id = r.id AND rm.menu_id = m.id
  );
