-- Generic document engine: document header
CREATE TABLE sys_document (
    id           BIGSERIAL PRIMARY KEY,
    doc_type     VARCHAR(64)  NOT NULL,
    doc_no       VARCHAR(64)  NOT NULL UNIQUE,
    doc_date     DATE         NOT NULL,
    partner_id   BIGINT       NULL,
    partner_name VARCHAR(128) NULL,
    total_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    tax_amount   NUMERIC(18,2) NOT NULL DEFAULT 0,
    status       VARCHAR(32)  NOT NULL DEFAULT 'DRAFT',
    remark       VARCHAR(512) NULL,
    created_by   VARCHAR(64)  NULL,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_sys_document_type_status ON sys_document (doc_type, status);
CREATE INDEX idx_sys_document_no ON sys_document (doc_no);
