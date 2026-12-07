-- ERP master data: customers and suppliers (partners)
CREATE TABLE sys_md_partner (
    id           BIGSERIAL PRIMARY KEY,
    partner_code VARCHAR(64)  NOT NULL UNIQUE,
    partner_name VARCHAR(128) NOT NULL,
    partner_type VARCHAR(16)  NOT NULL,   -- 'C'=客户 'S'=供应商
    contact      VARCHAR(64)  NULL,
    phone        VARCHAR(32)  NULL,
    email        VARCHAR(128) NULL,
    address      VARCHAR(256) NULL,
    tax_no       VARCHAR(64)  NULL,
    credit_limit NUMERIC(18,2) NOT NULL DEFAULT 0,
    status       VARCHAR(16)  NOT NULL DEFAULT '1',   -- '1'=启用 '0'=停用
    remark       VARCHAR(512) NULL,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_sys_md_partner_type ON sys_md_partner (partner_type, status);
