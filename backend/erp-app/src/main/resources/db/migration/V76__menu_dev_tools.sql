-- ★ 补上「开发者工具 → 代码生成器」的菜单入口
--
-- 背景：代码生成器页面（/tools/codegen）在前端静态路由里存在，
-- 但 V74 只给主数据/单据/审批配了菜单。菜单改成后端驱动以后，
-- 数据库里没有的菜单 = 侧边栏看不到，所以这里补一条。
--
-- 不挂权限码（permission_code = NULL）：
-- 代码生成器是纯前端生成骨架、不写库，用「角色分配菜单」控制可见性就够了。

INSERT INTO sys_menu (parent_id, menu_name, menu_type, path, component, icon,
                      permission_code, order_num, visible, status, builtin)
SELECT NULL, '开发者工具', 'M', '/tools', 'Layout', 'wrench',
       NULL, 9, TRUE, '1', TRUE
WHERE NOT EXISTS (SELECT 1 FROM sys_menu WHERE path = '/tools');

INSERT INTO sys_menu (parent_id, menu_name, menu_type, path, component, icon,
                      permission_code, order_num, visible, status, builtin)
SELECT p.id, '代码生成器', 'C', '/tools/codegen', 'tools/codegen/index', 'code',
       NULL, 1, TRUE, '1', TRUE
FROM sys_menu p
WHERE p.path = '/tools' AND p.menu_type = 'M'
  AND NOT EXISTS (SELECT 1 FROM sys_menu m WHERE m.path = '/tools/codegen');

-- 授给内置 USER_ADMIN 角色
INSERT INTO sys_role_menu (role_id, menu_id)
SELECT r.id, m.id
FROM role r, sys_menu m
WHERE r.code = 'USER_ADMIN'
  AND (m.path = '/tools' OR m.path LIKE '/tools/%')
  AND NOT EXISTS (
      SELECT 1 FROM sys_role_menu rm WHERE rm.role_id = r.id AND rm.menu_id = m.id
  );
