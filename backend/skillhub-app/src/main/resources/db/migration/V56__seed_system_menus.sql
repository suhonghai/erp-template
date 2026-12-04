-- ★ 菜单种子数据
--
-- 内容照抄前端 src/router/index.js 的 asyncRoutes —— 「菜单存后端」上线即有数据，
-- 交付方不用从头配一遍菜单。
--
-- ★ 这批数据 builtin = TRUE：只允许改名/改顺序/改图标，不允许删除
--   （避免把前端路由表依赖的内置页面删掉后整个后台不可用）。
--
-- ★ component 路径不带 '@/views/' 前缀也不带 '.vue' 后缀：
--   顶级目录填 Layout，错误页目录填 EmptyLayout，其余填 views 下的相对路径。
--
-- ★ path 一律存「完整路径」（子菜单也带前缀），前端拼路由时直接用即可。

INSERT INTO sys_menu (id, parent_id, menu_name, menu_type, path, component, icon,
                      permission_code, order_num, visible, status, builtin) VALUES
-- ── 首页 ────────────────────────────────────────────────────────────────
(1,  NULL, '首页',       'M', '/',          'Layout',        'home',       NULL,                 1, TRUE, '1', TRUE),
(2,  1,   '首页',       'C', '/index',     'index/index',   'home',       NULL,                 1, TRUE, '1', TRUE),

-- ── 系统管理 ────────────────────────────────────────────────────────────
(10, NULL, '系统管理',   'M', '/system',    'Layout',        'cog',        NULL,                 2, TRUE, '1', TRUE),
(11, 10,  '用户管理',   'C', '/system/user',    'system/user/index',    'user',        'system:user:list',    1, TRUE, '1', TRUE),
(12, 10,  '角色权限',   'C', '/system/role',    'system/role/index',    'shield',      'system:role:list',    2, TRUE, '1', TRUE),
(13, 10,  '字典管理',   'C', '/system/dict',    'system/dict/index',    'list-ul',     'system:dict:list',    3, TRUE, '1', TRUE),
(14, 10,  '参数配置',   'C', '/system/config',  'system/config/index',  'cogs',        'system:config:list',  4, TRUE, '1', TRUE),
(15, 10,  '公告管理',   'C', '/system/notice',  'system/notice/index',  'bell',        'system:notice:list',  5, TRUE, '1', TRUE),
(16, 10,  '部门管理',   'C', '/system/dept',    'system/dept/index',    'folder-open', 'system:dept:list',    6, TRUE, '1', TRUE),
(17, 10,  '岗位管理',   'C', '/system/post',    'system/post/index',    'table',       'system:post:list',    7, TRUE, '1', TRUE),

-- ── 组件示例 ────────────────────────────────────────────────────────────
(20, NULL, '组件示例',   'M', '/components', 'Layout',        'code',       NULL,                 3, TRUE, '1', TRUE),
(21, 20,  '业务通用组件', 'C', '/components/erp', 'components/erp', 'th-large', NULL,              1, TRUE, '1', TRUE),

-- ── 偏好设置 ────────────────────────────────────────────────────────────
(30, NULL, '偏好设置',   'M', '/settings',  'Layout',        'cogs',       NULL,                 4, TRUE, '1', TRUE),
(31, 30,  '偏好设置',   'C', '/settings/index', 'settings/index', 'palette', NULL,               1, TRUE, '1', TRUE),

-- ── 个人中心 ────────────────────────────────────────────────────────────
(40, NULL, '个人中心',   'M', '/profile',   'Layout',        'user',       NULL,                 5, TRUE, '1', TRUE),
(41, 40,  '个人中心',   'C', '/profile/index', 'profile/index', 'user',     NULL,                 1, TRUE, '1', TRUE),

-- ── 示例页面（上游 vue-admin-better 自带的组件示例，数据为静态假数据，仅供参考）──
(50, NULL, '示例页面',   'M', '/examples',  'Layout',        'th-large',   NULL,                 6, TRUE, '1', TRUE),
(51, 50,  '表格示例',   'C', '/examples/table',       'examples/table',       'table',       NULL,  1, TRUE, '1', TRUE),
(52, 50,  '表单示例',   'C', '/examples/form',        'examples/form',        'file-alt',    NULL,  2, TRUE, '1', TRUE),
(53, 50,  '上传下载',   'C', '/examples/upload',      'examples/upload',      'image',       NULL,  3, TRUE, '1', TRUE),
(54, 50,  '富文本编辑器', 'C', '/examples/editor',     'examples/editor',      'edit',        NULL,  4, TRUE, '1', TRUE),
(55, 50,  '树形控件',   'C', '/examples/tree',        'examples/tree',        'folder',      NULL,  5, TRUE, '1', TRUE),
(56, 50,  '图标库',     'C', '/examples/icon',        'examples/icon',        'star',        NULL,  6, TRUE, '1', TRUE),
(57, 50,  '图表示例',   'C', '/examples/chart',       'examples/chart',       'chart-pie',   NULL,  7, TRUE, '1', TRUE),
(58, 50,  '数据统计',   'C', '/examples/statistics',  'examples/statistics',  'chart-bar',   NULL,  8, TRUE, '1', TRUE),
(59, 50,  '权限按钮',   'C', '/examples/permissions', 'examples/permissions', 'lock',        NULL,  9, TRUE, '1', TRUE),
(60, 50,  '工作流',     'C', '/examples/workflow',    'examples/workflow',    'code-branch', NULL, 10, TRUE, '1', TRUE),
(61, 50,  '订单示例',   'C', '/examples/order',       'examples/order',       'shopping-cart', NULL, 11, TRUE, '1', TRUE),
(62, 50,  '商品示例',   'C', '/examples/product',     'examples/product',     'store',       NULL, 12, TRUE, '1', TRUE),
(63, 50,  '客户示例',   'C', '/examples/customer',    'examples/customer',    'user',        NULL, 13, TRUE, '1', TRUE),
(64, 50,  '项目示例',   'C', '/examples/project',     'examples/project',     'folder',      NULL, 14, TRUE, '1', TRUE),
(65, 50,  '任务示例',   'C', '/examples/task',        'examples/task',        'th',          NULL, 15, TRUE, '1', TRUE),
(66, 50,  '团队示例',   'C', '/examples/team',        'examples/team',        'users',       NULL, 16, TRUE, '1', TRUE),
(67, 50,  '活动示例',   'C', '/examples/campaign',    'examples/campaign',    'marker',      NULL, 17, TRUE, '1', TRUE),
(68, 50,  '知识库示例', 'C', '/examples/knowledge',   'examples/knowledge',   'file-code',   NULL, 18, TRUE, '1', TRUE),
(69, 50,  '日历示例',   'C', '/examples/calendar',    'examples/calendar',    'calendar-alt', NULL, 19, TRUE, '1', TRUE),
(70, 50,  '通知示例',   'C', '/examples/notification', 'examples/notification', 'bell',       NULL, 20, TRUE, '1', TRUE),
(71, 50,  '多级菜单',   'C', '/examples/nested',      'examples/nested',      'folder-open', NULL, 21, TRUE, '1', TRUE),
(72, 50,  '设置示例',   'C', '/examples/settings',    'examples/settings',    'cog',         NULL, 22, TRUE, '1', TRUE),
(73, 50,  '帮助示例',   'C', '/examples/help',        'examples/help',        'question-circle', NULL, 23, TRUE, '1', TRUE),
(74, 50,  'Vue3 示例',  'C', '/examples/vue3-demo',   'examples/vue3Demo/index', 'code',     NULL, 24, TRUE, '1', TRUE),

-- ── 错误页 ──────────────────────────────────────────────────────────────
(90, NULL, '错误页',     'M', '/error',     'EmptyLayout',   'bug',        NULL,                 7, TRUE, '1', TRUE),
(91, 90,  '401',        'C', '/error/401', '401',           NULL,         NULL,                 1, TRUE, '1', TRUE),
(92, 90,  '404',        'C', '/error/404', '404',           NULL,         NULL,                 2, TRUE, '1', TRUE);

-- 显式指定了主键，把序列推到最大值之后，后续插入不会主键冲突。
SELECT setval(pg_get_serial_sequence('sys_menu', 'id'), (SELECT MAX(id) FROM sys_menu));

-- ★ 超级管理员在代码里直接放行全部启用菜单，不走 role_menu 过滤。
--   这里只给内置的「用户管理员」角色预置菜单，保证 ERP 交付方第一次登录就能看到完整后台。
INSERT INTO sys_role_menu (role_id, menu_id)
SELECT r.id, m.id
FROM role r, sys_menu m
WHERE r.code = 'USER_ADMIN'
ON CONFLICT DO NOTHING;
