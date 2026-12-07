-- role 表补充启用状态列，与 ERP 其余系统表（sys_dict_type / sys_config 等）保持一致。
-- 状态取值沿用 SysStatus：'1' 启用，'0' 停用。

ALTER TABLE role
    ADD COLUMN IF NOT EXISTS status VARCHAR(16) NOT NULL DEFAULT '1';

UPDATE role SET status = '1' WHERE status IS NULL;
