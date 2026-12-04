-- ★ 补上「菜单管理」的入口与权限码
--
-- 背景：V56 把当时的全部前端路由种进了 sys_menu，但那时「菜单管理」页面
-- 还没做出来，所以种子数据里**没有这一条**。
-- 结果：菜单改成后端驱动之后，管理菜单自己的入口没了 —— 用户进不去这个页面，
-- 也就没法在界面上增删菜单（只能改数据库）。
--
-- 这是一个自举问题：菜单管理页必须有一条内置菜单，否则无法通过界面维护菜单。
--
-- 另外 V50 建了 system 分组的权限码，但没有 system:menu:* —— 菜单管理页
-- 的按钮（新增/编辑/删除/分配）需要权限标识，这里一并补上。

-- ---------- 1. 权限码 ----------
INSERT INTO permission (code, name, group_code) VALUES
('system:menu:list', '菜单查询', 'system'),
('system:menu:create', '菜单新增', 'system'),
('system:menu:update', '菜单修改', 'system'),
('system:menu:delete', '菜单删除', 'system'),
('system:menu:assign', '角色分配菜单', 'system')
ON CONFLICT (code) DO NOTHING;

-- ---------- 2. 菜单项 ----------
-- 挂在「系统管理」目录下（path = '/system'，menu_type = 'M'）。
-- component 用相对路径 'system/menu/index'，与前端 import.meta.glob 的解析方式一致。
-- builtin = TRUE —— 内置菜单只允许改，不允许删（防止把自己删掉后进不来）。
INSERT INTO sys_menu (parent_id, menu_name, menu_type, path, component, icon,
                      permission_code, order_num, visible, status, builtin)
SELECT s.id, '菜单管理', 'C', '/system/menu', 'system/menu/index', 'list-ul',
       'system:menu:list', 8, TRUE, '1', TRUE
FROM sys_menu s
WHERE s.path = '/system' AND s.menu_type = 'M'
  AND NOT EXISTS (
      SELECT 1 FROM sys_menu m WHERE m.path = '/system/menu'
  )
LIMIT 1;

-- ---------- 3. 授予内置 USER_ADMIN 角色 ----------
-- 让「用户管理员」默认就能进菜单管理（否则新装的模板里这个页面只有 SUPER_ADMIN 能进，
-- 交接给客户时容易卡住）。
INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM role r, permission p
WHERE r.code = 'USER_ADMIN'
  AND p.code IN ('system:menu:list', 'system:menu:create', 'system:menu:update',
                 'system:menu:delete', 'system:menu:assign')
  AND NOT EXISTS (
      SELECT 1 FROM role_permission rp
      WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
