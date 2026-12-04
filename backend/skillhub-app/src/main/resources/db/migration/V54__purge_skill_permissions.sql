-- ★ 清掉 skill 领域遗留的权限码
--
-- V49 删掉了 skill 系列的**表**，但 permission / role_permission 里
-- 还留着技能领域专用的权限码（发布技能、审核技能、提升申请…）。
-- 结果是「角色权限」页面上仍然能看到这些点不了的权限，容易误导使用者。
--
-- audit:read（查看审计日志）保留 —— 审计日志模块还在。

DELETE FROM role_permission
WHERE permission_id IN (
    SELECT id FROM permission WHERE group_code IN ('skill', 'review', 'promotion')
);

DELETE FROM permission
WHERE group_code IN ('skill', 'review', 'promotion');

-- SKILL_ADMIN 这个内置角色随 skill 领域一起废弃了：没有任何代码引用它
-- （只有历史测试里的 fixture），也没有用户绑定。留着只会在「角色管理」里
-- 多出一个永远点不动的角色，所以一并清掉。
DELETE FROM role_permission
WHERE role_id IN (SELECT id FROM role WHERE code = 'SKILL_ADMIN');

DELETE FROM user_role_binding
WHERE role_id IN (SELECT id FROM role WHERE code = 'SKILL_ADMIN');

DELETE FROM role WHERE code = 'SKILL_ADMIN';
