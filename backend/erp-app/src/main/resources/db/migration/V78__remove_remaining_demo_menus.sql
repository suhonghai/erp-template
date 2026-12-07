-- ★ 补删 V77 漏掉的三个演示类菜单
--
-- 背景：V77 清理了业务模块（字典/参数/公告/部门岗位/主数据/单据/审批流）
-- 和个人中心、错误页、代码生成器的菜单，但路径清单里**漏写了三个顶级目录**：
--   '/components'（业务通用组件）、'/settings'（偏好设置）、'/examples'（示例页面）
--
-- 而 V77 的 `path LIKE '/examples/%'` 这类子项匹配**覆盖不到顶级目录本身**
-- （顶级目录的 path 就是 '/examples'，不带斜杠后缀），
-- 结果这三个目录连同 24 个子项全留在菜单里 ——
-- 可对应的前端页面已经删了，点进去必然 404。
--
-- 这里补上：先删角色-菜单关联，再删菜单记录。
--
-- ★★ 顺带记一条教训：**已经执行过的迁移文件，一个字都不能再改** ——
--   Flyway 校验历史迁移的 checksum，改了注释也会导致启动直接失败
--   （Validate failed: Migrations have failed validation）。
--   要补充说明就写在新迁移里，别动老文件。（V77 就被手贱改过一次注释，直接把服务搞挂了。）

DELETE FROM sys_role_menu
WHERE menu_id IN (
    SELECT id FROM sys_menu
    WHERE path IN ('/components', '/settings', '/examples')
       OR path LIKE '/components/%'
       OR path LIKE '/settings/%'
       OR path LIKE '/examples/%'
);

DELETE FROM sys_menu
WHERE path IN ('/components', '/settings', '/examples')
   OR path LIKE '/components/%'
   OR path LIKE '/settings/%'
   OR path LIKE '/examples/%';
