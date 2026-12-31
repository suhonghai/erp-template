-- ============================================================================
-- V6：为非超管角色补齐菜单授权
--
-- 背景（code-review-2026-12-31.md 第 3 条）：
--   V2 种子给 role_permission 配好了 USER_ADMIN / AUDITOR 的权限码，却漏了
--   sys_role_menu（角色→菜单）的授权记录。SysMenuService.userMenuTree 对
--   非 SUPER_ADMIN 角色只返回 sys_role_menu 里授权过的菜单，表是空的 →
--   这些角色登录后菜单树为空，前端只加载公共页面，侧边栏没有系统管理入口。
--   只有 SUPER_ADMIN 走全量放行分支，所以用超管测不出来。
--
-- 授权范围（与角色职责对齐）：
--   · USER_ADMIN（role_id=3）：系统管理目录 + 用户管理 + 角色权限 + 菜单管理
--     （这些页面后端 @PreAuthorize 本就允许 USER_ADMIN 访问，缺的只是菜单授权）。
--   · AUDITOR（role_id=4）：只有 audit:read 权限码，而审计日志的前端页面
--     当前不存在，故不授业务菜单；仅授首页 + 个人中心，保证登录后可用。
--   · 首页(1) / 个人中心(111) 对所有登录角色都授，保证「头像 → 个人中心」
--     路由能注册（/profile 不在侧边栏显示，但路由必须存在，否则点击 404）。
--
-- ★ 幂等：sys_role_menu 无唯一约束，这里用 NOT EXISTS 防止重复插入
--   （不依赖「只跑一次」的假设，用户可能已手动配过部分授权）。
-- ============================================================================

INSERT INTO public.sys_role_menu (role_id, menu_id)
SELECT v.role_id, v.menu_id
FROM (VALUES
    -- USER_ADMIN
    (3::bigint, 1::bigint),   -- 首页
    (3::bigint, 10::bigint),  -- 系统管理
    (3::bigint, 11::bigint),  -- 用户管理
    (3::bigint, 12::bigint),  -- 角色权限
    (3::bigint, 95::bigint),  -- 菜单管理
    (3::bigint, 111::bigint), -- 个人中心
    -- AUDITOR
    (4::bigint, 1::bigint),   -- 首页
    (4::bigint, 111::bigint)  -- 个人中心
) AS v(role_id, menu_id)
WHERE NOT EXISTS (
    SELECT 1
    FROM public.sys_role_menu rm
    WHERE rm.role_id = v.role_id
      AND rm.menu_id = v.menu_id
);
