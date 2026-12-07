-- ERP master data: units of measure
CREATE TABLE sys_md_unit (
    id         BIGSERIAL PRIMARY KEY,
    unit_code  VARCHAR(32)  NOT NULL UNIQUE,
    unit_name  VARCHAR(64)  NOT NULL,
    status     VARCHAR(16)  NOT NULL DEFAULT '1',
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
