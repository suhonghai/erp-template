-- ============================================================================
-- V5：给 local_credential.user_id 补唯一约束
--
-- 背景：
--   实体 LocalCredential 上早就声明了
--     @Column(name = "user_id", nullable = false, length = 128, unique = true)
--   但本项目 ddl-auto = validate —— 实体上的 unique = true 只影响 Hibernate
--   自己生成 DDL 的场景，Flyway 才是唯一的 schema 真相来源。
--   也就是说：**数据库层从来没强制过「一个账号只能有一条本地凭证」**。
--   合并账号（AccountMergeService.migrateLocalCredential）会把次账号的凭证行
--   改挂到主账号名下，如果哪天那段逻辑出了岔子，库里就会出现同 user_id 的两条凭证，
--   而按 user_id 查凭证（findByUserId）只会拿到其中一条 —— 另一条就成了脏数据。
--
-- 为什么不用像 V4 的 email 那样做「部分唯一索引」：
--   migrateLocalCredential 的语义保证合并后同 user_id 只会剩一条 ——
--     · 主次账号都有凭证 → 直接抛 409（error.auth.merge.localCredentialConflict），不产生重复；
--     · 只有次账号有凭证 → 把那行的 user_id 改成主账号的 → 主账号 1 条、次账号 0 条；
--     · 都没有 → 不动。
--   所以这里的约束是「全表唯一」，不需要排除任何行。
--   另：register / createUser / BootstrapAdminInitializer 都是「没有才建」，
--   PasswordResetService / LocalCredentialFailureService 只更新既有凭证 —— 都不会造重复。
--
-- ★ 存量数据策略：**检测 + 明确报错**，绝不自动删改数据。
--   库里已有重复 user_id 时本迁移直接失败，并打印出重复的具体 user_id，
--   由人工清理后重跑 —— 自动删凭证会改数据（可能删掉别人正在用的登录态），风险太高。
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0) 存量重复检测（有重复就让迁移失败，并把重复的 user_id 打印出来）
-- ---------------------------------------------------------------------------
DO $$
DECLARE
    dup_user_ids text;
BEGIN
    SELECT string_agg(v, ', ' ORDER BY v)
      INTO dup_user_ids
      FROM (
            SELECT user_id AS v
              FROM public.local_credential
             WHERE user_id IS NOT NULL
             GROUP BY user_id
            HAVING count(*) > 1
           ) d;

    IF dup_user_ids IS NOT NULL THEN
        RAISE EXCEPTION
            '[V5] local_credential.user_id 存在重复值：%。一个账号只能有一条本地凭证，请人工清理多余凭证后重新执行迁移 —— 本迁移不会自动删改数据。',
            dup_user_ids;
    END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- 1) user_id 唯一（一个账号只能有一条本地凭证）
--    按 user_id 查凭证（findByUserId，登录态 / 改密 / 失败计数都用它）直接命中这条索引。
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX local_credential_user_id_key
    ON public.local_credential (user_id);
