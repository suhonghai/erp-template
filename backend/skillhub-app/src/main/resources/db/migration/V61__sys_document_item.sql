-- Generic document engine: document line items
CREATE TABLE sys_document_item (
    id          BIGSERIAL PRIMARY KEY,
    document_id BIGINT        NOT NULL REFERENCES sys_document(id) ON DELETE CASCADE,
    line_no     INT            NOT NULL,
    item_id     BIGINT        NULL,
    item_code   VARCHAR(64)   NULL,
    item_name   VARCHAR(128)  NULL,
    unit        VARCHAR(32)   NULL,
    qty         NUMERIC(18,3) NOT NULL DEFAULT 0,
    price       NUMERIC(18,2) NOT NULL DEFAULT 0,
    tax_rate    NUMERIC(8,4)  NOT NULL DEFAULT 0,
    discount    NUMERIC(8,4)  NOT NULL DEFAULT 1,
    amount      NUMERIC(18,2) NOT NULL DEFAULT 0,
    remark      VARCHAR(512)  NULL
);

CREATE INDEX idx_sys_document_item_doc ON sys_document_item (document_id);
