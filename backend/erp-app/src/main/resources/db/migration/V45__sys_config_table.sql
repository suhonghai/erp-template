-- ERP system parameters (key/value runtime configuration)
CREATE TABLE sys_config (
    id            BIGSERIAL     PRIMARY KEY,
    config_key    VARCHAR(128)  NOT NULL,
    config_value  VARCHAR(1024),
    config_name   VARCHAR(128),
    remark        VARCHAR(512),
    created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_sys_config_key UNIQUE (config_key)
);
