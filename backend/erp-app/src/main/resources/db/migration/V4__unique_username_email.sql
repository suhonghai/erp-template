-- ============================================================================
-- V4：为本地账号补上 username / email 的唯一约束
--
-- 背景：
--   注册路径（LocalAuthService.register / AdminUserAppService.createUser）原先只有
--   「先查后存」的应用层预检 —— 两个并发注册同名 / 同邮箱的事务都能通过预检，
--   于是库里会留下重名账号。
--   实体上的 @Column(unique = true) 只影响 ddl-auto 生成的 DDL，而本项目
--   ddl-auto = validate（Flyway 是唯一的 schema 真相来源），
--   所以数据库层其实**一条唯一约束都没有**，并发场景直接穿透。
--
-- 约束语义（与代码对齐，不是凭空定的）：
--   · 应用层对 username / email 一律先 trim + toLowerCase 再比对
--     （existsByUsernameIgnoreCase / findByEmailIgnoreCase），
--     也就是**大小写不敏感唯一**。所以索引建在 upper() 上：
--     一来和代码语义一致，二来 Spring Data 的 IgnoreCase 查询生成的是
--     upper(col)=upper(:param)，索引能直接被用上（不会退化成全表扫）。
--   · username 唯一：public.local_credential.username（NOT NULL，全表唯一）。
--   · email 唯一：public.user_account.email（可空；NULL 之间互不冲突）。
--     但**只约束未被合并掉的账号**（merged_to_user_id IS NULL）——
--     账号合并后次账号会保留邮箱作为历史记录，它不该继续占用这个邮箱，
--     否则主账号接管邮箱时会撞约束（合并流程已改为：先把次账号落成 MERGED，
--     再把邮箱交接给主账号）。
--
-- ★ 存量数据策略：**检测 + 明确报错**，绝不自动改数据。
--   库里已有重复值时本迁移直接失败，并打印出重复的具体取值，
--   由人工清理后重跑 —— 自动去重会改数据（可能改掉别人的账号），风险太高。
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0) 存量重复检测（有重复就让迁移失败，并把重复值打印出来）
-- ---------------------------------------------------------------------------
DO $$
DECLARE
    dup_usernames text;
    dup_emails    text;
BEGIN
    SELECT string_agg(v, ', ' ORDER BY v)
      INTO dup_usernames
      FROM (
            SELECT upper(username) AS v
              FROM public.local_credential
             GROUP BY upper(username)
            HAVING count(*) > 1
           ) d;

    SELECT string_agg(v, ', ' ORDER BY v)
      INTO dup_emails
      FROM (
            SELECT upper(email) AS v
              FROM public.user_account
             WHERE merged_to_user_id IS NULL
               AND email IS NOT NULL
             GROUP BY upper(email)
            HAVING count(*) > 1
           ) d;

    IF dup_usernames IS NOT NULL THEN
        RAISE EXCEPTION
            '[V4] local_credential.username 存在重复值（忽略大小写后）：%。请人工清理这些账号后重新执行迁移 —— 本迁移不会自动删改数据。',
            dup_usernames;
    END IF;

    IF dup_emails IS NOT NULL THEN
        RAISE EXCEPTION
            '[V4] user_account.email 存在重复值（忽略大小写后，仅统计未被合并掉的账号）：%。请人工清理这些账号后重新执行迁移 —— 本迁移不会自动删改数据。',
            dup_emails;
    END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- 1) 用户名唯一（大小写不敏感）
--    登录查询 upper(username) = upper(:username) 直接命中这条索引。
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX local_credential_username_key
    ON public.local_credential (upper(username));

-- ---------------------------------------------------------------------------
-- 2) 邮箱唯一（大小写不敏感；只约束未被合并掉的账号）
--    合并掉的次账号保留邮箱作历史，不再占用这个邮箱。
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX user_account_email_key
    ON public.user_account (upper(email))
    WHERE merged_to_user_id IS NULL
      AND email IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 3) 上面那条是**部分唯一索引**（带 WHERE 过滤），按邮箱查全表的查询
--    （找回密码 findByEmailIgnoreCase / 管理员查重）用不上它，
--    补一条普通索引保证检索性能。
-- ---------------------------------------------------------------------------
CREATE INDEX user_account_email_idx
    ON public.user_account (upper(email));
