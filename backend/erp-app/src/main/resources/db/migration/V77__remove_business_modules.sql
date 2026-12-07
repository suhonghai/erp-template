-- ★ 精简 ERP 模板：移除用不上的业务模块
--
-- 背景：模板里塞了七组业务模块（数据字典 / 系统参数 / 通知公告 / 部门岗位 /
-- 主数据 / 通用单据引擎 / 通用审批流引擎），交付方只想要一个「模板骨架」，
-- 这些模块既占代码量又占菜单栏，全部清掉。
--
-- ★★ 本迁移只做「删除」，不做「新增」。
--   V1~V76 一个字都没动 —— Flyway 校验历史迁移的 checksum，
--   改任何一个文件都会让服务起不来（Detected applied migration not resolved locally）。
--   清理只能以「追加新迁移」的方式做，也就是这个 V77。
--
-- ★ 删除顺序（外键约束）：
--   1. 先删关联表（sys_role_menu / role_permission）
--   2. 再删 sys_menu / permission 主体
--   3. 最后删业务表（子表在前、父表在后，CASCADE 兜底）

-- ---------- 1. 清理菜单授权关联 ----------
DELETE FROM sys_role_menu
WHERE menu_id IN (
    SELECT id FROM sys_menu
    WHERE path IN (
              '/system/dict', '/system/dict-item', '/system/config',
              '/system/notice', '/system/dept', '/system/post',
              '/masterdata', '/document', '/approval',
              '/profile', '/error', '/tools'
          )
       OR path LIKE '/masterdata/%'
       OR path LIKE '/document/%'
       OR path LIKE '/approval/%'
       OR path LIKE '/profile/%'
       OR path LIKE '/error/%'
       OR path LIKE '/tools/%'
);

-- ---------- 2. 清理菜单记录 ----------
-- ★ '/profile'（个人中心）和 '/error'（错误页）只删菜单、不删代码：
--   前端页面还在，用户可以按 URL 直接访问。
-- ★ '/tools'（开发者工具 / 代码生成器）同理：代码生成器页面保留，只是从侧边栏摘掉。
DELETE FROM sys_menu
WHERE path IN (
          '/system/dict', '/system/dict-item', '/system/config',
          '/system/notice', '/system/dept', '/system/post',
          '/masterdata', '/document', '/approval',
          '/profile', '/error', '/tools'
      )
   OR path LIKE '/masterdata/%'
   OR path LIKE '/document/%'
   OR path LIKE '/approval/%'
   OR path LIKE '/profile/%'
   OR path LIKE '/error/%'
   OR path LIKE '/tools/%';

-- ---------- 3. 清理权限码授权关联 ----------
DELETE FROM role_permission
WHERE permission_id IN (
    SELECT id FROM permission
    WHERE code LIKE 'system:dict%'
       OR code LIKE 'system:config%'
       OR code LIKE 'system:notice%'
       OR code LIKE 'system:dept%'
       OR code LIKE 'system:post%'
       OR code LIKE 'masterdata:%'
       OR code LIKE 'document:%'
       OR code LIKE 'approval:%'
);

-- ---------- 4. 清理权限码 ----------
-- ★ 保留 system:user% / system:role% / system:menu% / system:permission%
DELETE FROM permission
WHERE code LIKE 'system:dict%'
   OR code LIKE 'system:config%'
   OR code LIKE 'system:notice%'
   OR code LIKE 'system:dept%'
   OR code LIKE 'system:post%'
   OR code LIKE 'masterdata:%'
   OR code LIKE 'document:%'
   OR code LIKE 'approval:%';

-- ---------- 5. 删除业务表 ----------
-- ★ 用 IF EXISTS + CASCADE：迁移可重复执行，表已不存在时也不会报错。

-- 审批流（子表在前）
DROP TABLE IF EXISTS sys_approval_record CASCADE;
DROP TABLE IF EXISTS sys_approval_instance CASCADE;
DROP TABLE IF EXISTS sys_approval_node CASCADE;
DROP TABLE IF EXISTS sys_approval_template CASCADE;

-- 通用单据引擎（子表在前）
DROP TABLE IF EXISTS sys_document_log CASCADE;
DROP TABLE IF EXISTS sys_document_item CASCADE;
DROP TABLE IF EXISTS sys_document CASCADE;
DROP TABLE IF EXISTS sys_document_sequence CASCADE;

-- 主数据
DROP TABLE IF EXISTS sys_md_currency CASCADE;
DROP TABLE IF EXISTS sys_md_unit CASCADE;
DROP TABLE IF EXISTS sys_md_warehouse CASCADE;
DROP TABLE IF EXISTS sys_md_item CASCADE;
DROP TABLE IF EXISTS sys_md_partner CASCADE;

-- 部门 / 岗位
DROP TABLE IF EXISTS sys_dept CASCADE;
DROP TABLE IF EXISTS sys_post CASCADE;

-- 通知公告
DROP TABLE IF EXISTS sys_notice CASCADE;

-- 系统参数
DROP TABLE IF EXISTS sys_config CASCADE;

-- 数据字典（子表在前）
DROP TABLE IF EXISTS sys_dict_item CASCADE;
DROP TABLE IF EXISTS sys_dict_type CASCADE;
