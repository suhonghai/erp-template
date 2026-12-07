-- ERP master data: items / materials
CREATE TABLE sys_md_item (
    id         BIGSERIAL PRIMARY KEY,
    item_code  VARCHAR(64)  NOT NULL UNIQUE,
    item_name  VARCHAR(128) NOT NULL,
    category   VARCHAR(64)  NULL,
    unit       VARCHAR(32)  NULL,
    spec       VARCHAR(128) NULL,
    price      NUMERIC(18,2) NOT NULL DEFAULT 0,
    tax_rate   NUMERIC(8,4)  NOT NULL DEFAULT 0,
    barcode    VARCHAR(64)  NULL,
    status     VARCHAR(16)  NOT NULL DEFAULT '1',
    remark     VARCHAR(512) NULL,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_sys_md_item_category ON sys_md_item (category, status);
