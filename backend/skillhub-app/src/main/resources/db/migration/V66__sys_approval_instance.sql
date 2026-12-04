-- ★ 通用审批流引擎 · 审批实例
--
-- 一张单据发起一次流程 = 一个实例。
--
--   * current_node_id  当前待办节点；实例进入终态后置空
--   * status           PENDING / APPROVED / REJECTED / CANCELLED
--   * template_id      没有 ON DELETE CASCADE —— 已经跑过流程的模板不允许删除，
--                      避免历史实例失去流程定义
--
-- 单据模块通过 (doc_type, doc_id) 反查自己当前挂在哪个流程上。

CREATE TABLE sys_approval_instance (
    id              BIGSERIAL   PRIMARY KEY,
    template_id     BIGINT      NOT NULL REFERENCES sys_approval_template (id),
    doc_type        VARCHAR(64) NOT NULL,
    doc_id          BIGINT      NOT NULL,
    doc_no          VARCHAR(64),
    title           VARCHAR(128),
    current_node_id BIGINT,
    status          VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    submitted_by    VARCHAR(64),
    submitted_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at     TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sys_approval_instance_doc ON sys_approval_instance (doc_type, doc_id);
CREATE INDEX idx_sys_approval_instance_status ON sys_approval_instance (status);
CREATE INDEX idx_sys_approval_instance_node ON sys_approval_instance (current_node_id);
CREATE INDEX idx_sys_approval_instance_template ON sys_approval_instance (template_id);
