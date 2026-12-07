-- ★ 通用审批流引擎 · 流程模板
--
-- 目标：把「一张单据要谁审、先审谁」从代码里搬到数据库，ERP 交付出去后
--       改审批链不用改代码、不用发版。
--
-- sys_approval_template  流程模板（一个单据类型对应一个模板）
-- sys_approval_node      流程节点（一个模板有多个节点，按 node_order 串成串行流程）
-- sys_approval_instance  审批实例（一张单据发起一次流程 = 一个实例）
-- sys_approval_record    审批记录（每个节点的每次动作写一条，构成完整审计轨迹）
--
-- 约定：
--   * code       流程编码，全局唯一，例如 'PURCHASE_ORDER_APPROVAL'
--   * doc_type   适用的单据类型，与单据引擎的 doc_type 对应
--   * status     '1'=启用 '0'=停用（停用的模板不能再发起新流程）
--   * node_type  APPROVAL=审批节点（进串行链） / COPY=抄送节点（不阻塞流程）

CREATE TABLE sys_approval_template (
    id         BIGSERIAL    PRIMARY KEY,
    code       VARCHAR(64)  NOT NULL UNIQUE,
    name       VARCHAR(128) NOT NULL,
    doc_type   VARCHAR(64)  NOT NULL,
    status     VARCHAR(16)  NOT NULL DEFAULT '1',
    remark     VARCHAR(512),
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sys_approval_template_doc_type ON sys_approval_template (doc_type);
CREATE INDEX idx_sys_approval_template_status ON sys_approval_template (status);
