-- ============================================================================
-- V80：把内置系统账号的标识改成中性名
--
-- 背景：模板从上游项目 fork 过来时，带了一个内置系统账号：
--         id = 'builtin-skill-publisher'
--         display_name = 'Built-in Skill Publisher'
--       它**没有任何凭据**（没有 local_credential，登录不了），
--       只用来占一个 user_id，把角色和权限绑上去。
--       但它的 id 和显示名会出现在「用户管理」列表和 API 响应里。
--
-- 为什么用新迁移而不是改 V43：
--   已执行的迁移被 Flyway 校验 checksum，改一个字启动即崩 —— 只能追加。
--
-- 为什么是「建新行 → 切引用 → 删旧行」三步：
--   指向 user_account(id) 的外键全是 NO ACTION（不级联）。
--   先改子表会把引用指向一个还不存在的 id → 外键报错；
--   先改主键又会被子表的旧引用挡住。只能三步走。
-- ============================================================================

-- ① 先建新账号行（属性照抄旧行，只换 id 和显示名）
INSERT INTO user_account (id, display_name, email, avatar_url, status,
                          merged_to_user_id, created_at, updated_at, system_account)
SELECT 'builtin-system-account', 'Built-in System Account',
       email, avatar_url, status, merged_to_user_id,
       created_at, updated_at, system_account
FROM user_account
WHERE id = 'builtin-skill-publisher';

-- ② 再把各子表的引用切到新 id
UPDATE local_credential         SET user_id = 'builtin-system-account' WHERE user_id = 'builtin-skill-publisher';
UPDATE identity_binding        SET user_id = 'builtin-system-account' WHERE user_id = 'builtin-skill-publisher';
UPDATE api_token               SET user_id = 'builtin-system-account' WHERE user_id = 'builtin-skill-publisher';
UPDATE audit_log               SET actor_user_id = 'builtin-system-account' WHERE actor_user_id = 'builtin-skill-publisher';
UPDATE namespace               SET created_by = 'builtin-system-account' WHERE created_by = 'builtin-skill-publisher';
UPDATE namespace_member        SET user_id = 'builtin-system-account' WHERE user_id = 'builtin-skill-publisher';
UPDATE user_role_binding       SET user_id = 'builtin-system-account' WHERE user_id = 'builtin-skill-publisher';
UPDATE password_reset_request  SET user_id = 'builtin-system-account' WHERE user_id = 'builtin-skill-publisher';
UPDATE password_reset_request  SET requested_by_user_id = 'builtin-system-account' WHERE requested_by_user_id = 'builtin-skill-publisher';
UPDATE profile_change_request  SET user_id = 'builtin-system-account' WHERE user_id = 'builtin-skill-publisher';
UPDATE profile_change_request  SET reviewer_id = 'builtin-system-account' WHERE reviewer_id = 'builtin-skill-publisher';
UPDATE account_merge_request   SET primary_user_id = 'builtin-system-account' WHERE primary_user_id = 'builtin-skill-publisher';
UPDATE account_merge_request   SET secondary_user_id = 'builtin-system-account' WHERE secondary_user_id = 'builtin-skill-publisher';

-- ③ 最后删掉旧行（此时已无人引用）
DELETE FROM user_account WHERE id = 'builtin-skill-publisher';
