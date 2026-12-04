-- ★ 业务模块（主数据 / 单据 / 审批流）的权限码与菜单入口
--
-- 背景：V59–V73 落地了三大业务模块（通用单据引擎、审批流引擎、主数据），
-- 但它们还没有菜单入口和按钮级权限码 —— 后端接口能用，界面上进不去。
--
-- 这里补齐：权限码 + 菜单树 + 授予内置 USER_ADMIN 角色。

-- ---------- 1. 权限码 ----------
INSERT INTO permission (code, name, group_code) VALUES
-- 主数据 · 客户供应商
('masterdata:partner:list', '客户供应商查询', 'masterdata'),
('masterdata:partner:create', '客户供应商新增', 'masterdata'),
('masterdata:partner:update', '客户供应商修改', 'masterdata'),
('masterdata:partner:delete', '客户供应商删除', 'masterdata'),
-- 主数据 · 商品
('masterdata:item:list', '商品查询', 'masterdata'),
('masterdata:item:create', '商品新增', 'masterdata'),
('masterdata:item:update', '商品修改', 'masterdata'),
('masterdata:item:delete', '商品删除', 'masterdata'),
-- 主数据 · 仓库
('masterdata:warehouse:list', '仓库查询', 'masterdata'),
('masterdata:warehouse:create', '仓库新增', 'masterdata'),
('masterdata:warehouse:update', '仓库修改', 'masterdata'),
('masterdata:warehouse:delete', '仓库删除', 'masterdata'),
-- 主数据 · 计量单位
('masterdata:unit:list', '计量单位查询', 'masterdata'),
('masterdata:unit:create', '计量单位新增', 'masterdata'),
('masterdata:unit:update', '计量单位修改', 'masterdata'),
('masterdata:unit:delete', '计量单位删除', 'masterdata'),
-- 主数据 · 币种
('masterdata:currency:list', '币种查询', 'masterdata'),
('masterdata:currency:create', '币种新增', 'masterdata'),
('masterdata:currency:update', '币种修改', 'masterdata'),
('masterdata:currency:delete', '币种删除', 'masterdata'),
-- 单据
('document:list', '单据查询', 'document'),
('document:create', '单据新增', 'document'),
('document:update', '单据修改', 'document'),
('document:delete', '单据删除', 'document'),
('document:submit', '单据提交', 'document'),
('document:approve', '单据审核', 'document'),
('document:reject', '单据驳回', 'document'),
('document:void', '单据作废', 'document'),
('document:sequence:list', '编号规则查询', 'document'),
('document:sequence:manage', '编号规则维护', 'document'),
-- 审批流
('approval:template:list', '流程模板查询', 'approval'),
('approval:template:manage', '流程模板维护', 'approval'),
('approval:instance:list', '审批实例查询', 'approval'),
('approval:instance:submit', '提交审批', 'approval'),
('approval:instance:approve', '审批通过', 'approval'),
('approval:instance:reject', '审批驳回', 'approval'),
('approval:task:list', '我的待办查询', 'approval')
ON CONFLICT (code) DO NOTHING;

-- ---------- 2. 菜单树 ----------
-- component 路径与前端 src/views/ 下的目录一一对应（不带 .vue 后缀），
-- 前端用 import.meta.glob 预编译后按路径解析。
-- ★ builtin = TRUE：内置菜单只允许改，不允许删。

-- 顶级目录：主数据
INSERT INTO sys_menu (parent_id, menu_name, menu_type, path, component, icon,
                      permission_code, order_num, visible, status, builtin)
SELECT NULL, '主数据', 'M', '/masterdata', 'Layout', 'database',
       NULL, 6, TRUE, '1', TRUE
WHERE NOT EXISTS (SELECT 1 FROM sys_menu WHERE path = '/masterdata');

-- 主数据子项
INSERT INTO sys_menu (parent_id, menu_name, menu_type, path, component, icon,
                      permission_code, order_num, visible, status, builtin)
SELECT p.id, v.menu_name, 'C', v.path, v.component, v.icon,
       v.permission_code, v.order_num, TRUE, '1', TRUE
FROM (VALUES
    ('客户供应商', '/masterdata/partner',   'masterdata/partner/index',   'user',       'masterdata:partner:list',   1),
    ('商品管理',   '/masterdata/item',      'masterdata/item/index',      'archive',    'masterdata:item:list',      2),
    ('仓库管理',   '/masterdata/warehouse', 'masterdata/warehouse/index', 'folder-open','masterdata:warehouse:list', 3),
    ('计量单位',   '/masterdata/unit',      'masterdata/unit/index',      'box-open',   'masterdata:unit:list',      4),
    ('币种管理',   '/masterdata/currency',  'masterdata/currency/index',  'money-bill', 'masterdata:currency:list',  5)
) AS v(menu_name, path, component, icon, permission_code, order_num),
sys_menu p
WHERE p.path = '/masterdata' AND p.menu_type = 'M'
  AND NOT EXISTS (SELECT 1 FROM sys_menu m WHERE m.path = v.path);

-- 顶级目录：单据管理
INSERT INTO sys_menu (parent_id, menu_name, menu_type, path, component, icon,
                      permission_code, order_num, visible, status, builtin)
SELECT NULL, '单据管理', 'M', '/document', 'Layout', 'file-code',
       NULL, 7, TRUE, '1', TRUE
WHERE NOT EXISTS (SELECT 1 FROM sys_menu WHERE path = '/document');

-- 单据子项
INSERT INTO sys_menu (parent_id, menu_name, menu_type, path, component, icon,
                      permission_code, order_num, visible, status, builtin)
SELECT p.id, v.menu_name, 'C', v.path, v.component, v.icon,
       v.permission_code, v.order_num, TRUE, '1', TRUE
FROM (VALUES
    ('单据列表', '/document/list',     'document/list/index',     'list-ul',  'document:list',            1),
    ('编号规则', '/document/sequence', 'document/sequence/index', 'bars',     'document:sequence:list',   2)
) AS v(menu_name, path, component, icon, permission_code, order_num),
sys_menu p
WHERE p.path = '/document' AND p.menu_type = 'M'
  AND NOT EXISTS (SELECT 1 FROM sys_menu m WHERE m.path = v.path);

-- 顶级目录：审批流
INSERT INTO sys_menu (parent_id, menu_name, menu_type, path, component, icon,
                      permission_code, order_num, visible, status, builtin)
SELECT NULL, '审批流', 'M', '/approval', 'Layout', 'check-circle',
       NULL, 8, TRUE, '1', TRUE
WHERE NOT EXISTS (SELECT 1 FROM sys_menu WHERE path = '/approval');

-- 审批流子项
INSERT INTO sys_menu (parent_id, menu_name, menu_type, path, component, icon,
                      permission_code, order_num, visible, status, builtin)
SELECT p.id, v.menu_name, 'C', v.path, v.component, v.icon,
       v.permission_code, v.order_num, TRUE, '1', TRUE
FROM (VALUES
    ('流程模板',   '/approval/template', 'approval/template/index', 'th-large', 'approval:template:list', 1),
    ('审批实例',   '/approval/instance', 'approval/instance/index', 'file-code','approval:instance:list', 2),
    ('我的待办',   '/approval/task',     'approval/task/index',     'bell',     'approval:task:list',     3)
) AS v(menu_name, path, component, icon, permission_code, order_num),
sys_menu p
WHERE p.path = '/approval' AND p.menu_type = 'M'
  AND NOT EXISTS (SELECT 1 FROM sys_menu m WHERE m.path = v.path);

-- ---------- 3. 授予内置 USER_ADMIN 角色 ----------
-- 菜单授权
INSERT INTO sys_role_menu (role_id, menu_id)
SELECT r.id, m.id
FROM role r, sys_menu m
WHERE r.code = 'USER_ADMIN'
  AND (m.path IN ('/masterdata', '/document', '/approval')
       OR m.path LIKE '/masterdata/%'
       OR m.path LIKE '/document/%'
       OR m.path LIKE '/approval/%')
  AND NOT EXISTS (
      SELECT 1 FROM sys_role_menu rm WHERE rm.role_id = r.id AND rm.menu_id = m.id
  );

-- 权限码授权
INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM role r, permission p
WHERE r.code = 'USER_ADMIN'
  AND p.group_code IN ('masterdata', 'document', 'approval')
  AND NOT EXISTS (
      SELECT 1 FROM role_permission rp WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
