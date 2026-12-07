-- ★ 菜单管理
--
-- 目标：把菜单从「写死在前端路由表」搬到后端，ERP 交付出去后改菜单不用改代码。
--
-- sys_menu       菜单树（目录 M / 菜单 C / 按钮 F）
-- sys_role_menu  角色 ↔ 菜单 授权关系（多对多，保存时全量覆盖）
--
-- 约定：
--   * menu_type     'M'=目录 'C'=菜单 'F'=按钮
--   * status        '1'=启用 '0'=停用（停用的菜单不进 /api/v1/auth/menu）
--   * visible       FALSE = 侧边栏不显示，但路由仍然可达
--   * builtin       TRUE = 内置（种子）菜单，只允许改不允许删
--   * component     不带 '@/views/' 前缀也不带 '.vue' 后缀，例如 system/user/index；
--                   顶级目录填 Layout，错误页目录填 EmptyLayout（与前端现有约定一致）

CREATE TABLE sys_menu (
    id              BIGSERIAL    PRIMARY KEY,
    parent_id       BIGINT       NULL,
    menu_name       VARCHAR(64)  NOT NULL,
    menu_type       VARCHAR(8)   NOT NULL,
    path            VARCHAR(128) NULL,
    component       VARCHAR(128) NULL,
    icon            VARCHAR(64)  NULL,
    permission_code VARCHAR(64)  NULL,
    order_num       INT          NOT NULL DEFAULT 0,
    visible         BOOLEAN      NOT NULL DEFAULT TRUE,
    status          VARCHAR(16)  NOT NULL DEFAULT '1',
    builtin         BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sys_menu_parent ON sys_menu (parent_id);
CREATE INDEX idx_sys_menu_order ON sys_menu (order_num);

-- ★ role_id 的外键指向 role(id)（平台 RBAC 角色表），不是 sys_menu(id)。
--   菜单被删除时授权关系一并清理（CASCADE），角色被删除时同理。
CREATE TABLE sys_role_menu (
    role_id BIGINT NOT NULL REFERENCES role (id) ON DELETE CASCADE,
    menu_id BIGINT NOT NULL REFERENCES sys_menu (id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, menu_id)
);

CREATE INDEX idx_sys_role_menu_menu_id ON sys_role_menu (menu_id);
