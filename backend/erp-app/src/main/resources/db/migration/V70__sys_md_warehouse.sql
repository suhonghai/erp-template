-- ERP master data: warehouses
CREATE TABLE sys_md_warehouse (
    id             BIGSERIAL PRIMARY KEY,
    warehouse_code VARCHAR(64)  NOT NULL UNIQUE,
    warehouse_name VARCHAR(128) NOT NULL,
    address        VARCHAR(256) NULL,
    manager        VARCHAR(64)  NULL,
    phone          VARCHAR(32)  NULL,
    status         VARCHAR(16)  NOT NULL DEFAULT '1',
    remark         VARCHAR(512) NULL,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);
