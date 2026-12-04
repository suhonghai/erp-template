-- ★ 通用审批流引擎 · 流程节点
--
-- 一个模板有多个节点，按 node_order（从 1 开始）串成串行流程。
-- approver_role 存的是「角色码」（对应 role.code），不是用户 ID ——
-- 持有该角色的任何人都能审这一节点，换人不改流程模板。

CREATE TABLE sys_approval_node (
    id            BIGSERIAL   PRIMARY KEY,
    template_id   BIGINT      NOT NULL REFERENCES sys_approval_template (id) ON DELETE CASCADE,
    node_name     VARCHAR(64) NOT NULL,
    node_order    INT         NOT NULL,
    approver_role VARCHAR(64) NOT NULL,
    node_type     VARCHAR(16) NOT NULL DEFAULT 'APPROVAL',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sys_approval_node_tpl ON sys_approval_node (template_id, node_order);
CREATE INDEX idx_sys_approval_node_role ON sys_approval_node (approver_role);
