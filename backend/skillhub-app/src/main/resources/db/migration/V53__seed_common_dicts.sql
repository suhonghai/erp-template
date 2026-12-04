-- ★ 初始化常用数据字典
--
-- 模板自带的字典：状态、是否、性别、公告类型。
-- 这些是所有后台系统都会用到的枚举，先建好可以让
-- DictSelect / 公告管理 / 用户管理 一上来就有数据可下拉，
-- 也方便使用者照着 clone 自己的字典。
--
-- 注意 status 统一用 '1' = 启用 / '0' = 停用（见 SysStatus）。

INSERT INTO sys_dict_type (dict_type, dict_name, remark, status) VALUES
('sys_normal_disable', '系统状态', '启用 / 停用，几乎所有模块共用', '1'),
('sys_yes_no', '是否', '通用布尔选项', '1'),
('sys_user_sex', '用户性别', '性别选项', '1'),
('sys_notice_type', '公告类型', '通知 / 公告', '1')
ON CONFLICT (dict_type) DO NOTHING;

INSERT INTO sys_dict_item (dict_type, dict_label, dict_value, sort_order, status) VALUES
('sys_normal_disable', '启用', '1', 1, '1'),
('sys_normal_disable', '停用', '0', 2, '1'),
('sys_yes_no', '是', 'Y', 1, '1'),
('sys_yes_no', '否', 'N', 2, '1'),
('sys_user_sex', '男', '1', 1, '1'),
('sys_user_sex', '女', '2', 2, '1'),
('sys_user_sex', '未知', '0', 3, '1'),
('sys_notice_type', '通知', '1', 1, '1'),
('sys_notice_type', '公告', '2', 2, '1');
