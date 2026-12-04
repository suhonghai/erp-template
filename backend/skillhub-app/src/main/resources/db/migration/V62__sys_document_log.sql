-- Generic document engine: business ledger (one row per business action)
CREATE TABLE sys_document_log (
    id            BIGSERIAL PRIMARY KEY,
    document_id   BIGINT       NOT NULL REFERENCES sys_document(id) ON DELETE CASCADE,
    action        VARCHAR(32)  NOT NULL,
    from_status   VARCHAR(32)  NULL,
    to_status     VARCHAR(32)  NULL,
    operator_id   VARCHAR(64)  NULL,
    operator_name VARCHAR(64)  NULL,
    remark        VARCHAR(512) NULL,
    operated_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_sys_document_log_doc ON sys_document_log (document_id);
