-- ★ 通用审批流引擎 · 审批记录
--
-- 每个节点的每次动作写一条：提交 / 通过 / 驳回 / 撤销。
-- 这张表是审批流程的完整审计轨迹，只追加不修改。

CREATE TABLE sys_approval_record (
    id            BIGSERIAL   PRIMARY KEY,
    instance_id   BIGINT      NOT NULL REFERENCES sys_approval_instance (id) ON DELETE CASCADE,
    node_id       BIGINT,
    node_name     VARCHAR(64),
    approver_id   VARCHAR(64),
    approver_name VARCHAR(64),
    action        VARCHAR(32) NOT NULL,
    comment       VARCHAR(512),
    acted_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sys_approval_record_inst ON sys_approval_record (instance_id);
