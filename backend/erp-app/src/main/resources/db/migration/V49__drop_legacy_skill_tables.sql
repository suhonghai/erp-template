-- ★ 删除 skill 领域的遗留表
--
-- 背景：本模板 fork 自 skillhub-me，其数据库 schema 里带了一整套「技能包」
-- 领域表（skill / skill_version / skill_label / review_task / promotion_request …）。
-- 这些领域的 **Java 代码已经在 fork 阶段全部删除**（404 个文件），表本身却留在库里，
-- 既占空间又让人误以为模板还带技能包功能。
--
-- 为什么用 V70 而不是改动历史迁移：Flyway 校验历史迁移的 checksum，
-- 改写 V1~V43 会导致校验失败、启动即崩。正确做法是**追加**一个新迁移来删表。
--
-- 下面这些表经核对，**代码里已无任何 @Entity / 原生 SQL 引用**：
--   · @Table 清单里不出现
--   · 原生 SQL（from/join/into/update）里不出现
--   · skillhub-search 的 SearchRebuildService 只是接口（rebuildBySkill），
--     实现类随 skill 领域一起删了，没有实现方在写 skill_search_document
--   · user_notification 表由 V12 governance_notifications 建，
--     但通知模块的实体用的是 notification / notification_preference 两张表
--
-- CASCADE：这些表之间以及与 user_account 之间存在外键（如 skill_label → skill，
-- skill_version → skill），按依赖顺序 DROP，并让外键一并清理。

DROP TABLE IF EXISTS skill_label CASCADE;
DROP TABLE IF EXISTS skill_file CASCADE;
DROP TABLE IF EXISTS skill_rating CASCADE;
DROP TABLE IF EXISTS skill_report CASCADE;
DROP TABLE IF EXISTS skill_star CASCADE;
DROP TABLE IF EXISTS skill_subscription CASCADE;
DROP TABLE IF EXISTS skill_storage_delete_compensation CASCADE;
DROP TABLE IF EXISTS skill_tag CASCADE;
DROP TABLE IF EXISTS skill_version_stats CASCADE;
DROP TABLE IF EXISTS skill_search_document CASCADE;
DROP TABLE IF EXISTS skill_version CASCADE;
DROP TABLE IF EXISTS skill CASCADE;

DROP TABLE IF EXISTS label_translation CASCADE;
DROP TABLE IF EXISTS label_definition CASCADE;

DROP TABLE IF EXISTS review_task CASCADE;
DROP TABLE IF EXISTS promotion_request CASCADE;

DROP TABLE IF EXISTS security_audit CASCADE;
DROP TABLE IF EXISTS user_notification CASCADE;
