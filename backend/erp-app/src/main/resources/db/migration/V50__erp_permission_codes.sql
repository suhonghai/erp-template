-- 为 ERP 系统管理菜单补充权限码。
--
-- 现有 permission 表结构（见 V1__init_schema.sql）：
--   id        BIGSERIAL PRIMARY KEY
--   code      VARCHAR(128) NOT NULL UNIQUE
--   name      VARCHAR(128) NOT NULL
--   group_code VARCHAR(64)
--
-- 上游 skillhub-me 自带的权限码为 skill/review/promotion/user/audit 五组，
-- 本迁移新增 system 分组，供 ERP 管理端（用户、角色、权限、字典、参数、
-- 公告、部门、岗位）使用。命名规则：system:<模块>:<动作>。

INSERT INTO permission (code, name, group_code) VALUES
-- 用户管理
('system:user:list', '用户查询', 'system'),
('system:user:create', '用户新增', 'system'),
('system:user:update', '用户修改', 'system'),
('system:user:delete', '用户删除', 'system'),
('system:user:reset-password', '重置密码', 'system'),
-- 角色管理
('system:role:list', '角色查询', 'system'),
('system:role:create', '角色新增', 'system'),
('system:role:update', '角色修改', 'system'),
('system:role:delete', '角色删除', 'system'),
('system:role:assign-permission', '角色分配权限', 'system'),
-- 权限管理
('system:permission:list', '权限查询', 'system'),
-- 字典管理
('system:dict:list', '字典查询', 'system'),
('system:dict:create', '字典新增', 'system'),
('system:dict:update', '字典修改', 'system'),
('system:dict:delete', '字典删除', 'system'),
('system:dict-item:list', '字典项查询', 'system'),
('system:dict-item:create', '字典项新增', 'system'),
('system:dict-item:update', '字典项修改', 'system'),
('system:dict-item:delete', '字典项删除', 'system'),
-- 参数配置
('system:config:list', '参数查询', 'system'),
('system:config:create', '参数新增', 'system'),
('system:config:update', '参数修改', 'system'),
('system:config:delete', '参数删除', 'system'),
-- 公告管理
('system:notice:list', '公告查询', 'system'),
('system:notice:create', '公告新增', 'system'),
('system:notice:update', '公告修改', 'system'),
('system:notice:delete', '公告删除', 'system'),
-- 部门管理
('system:dept:list', '部门查询', 'system'),
('system:dept:create', '部门新增', 'system'),
('system:dept:update', '部门修改', 'system'),
('system:dept:delete', '部门删除', 'system'),
-- 岗位管理
('system:post:list', '岗位查询', 'system'),
('system:post:create', '岗位新增', 'system'),
('system:post:update', '岗位修改', 'system'),
('system:post:delete', '岗位删除', 'system')
ON CONFLICT (code) DO NOTHING;

-- 把新增的 ERP 权限授予内置的用户管理员角色（超级管理员在 RbacService 中自动拥有全部权限）。
INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM role r, permission p
WHERE r.code = 'USER_ADMIN'
  AND p.group_code = 'system'
ON CONFLICT DO NOTHING;
