-- ERP job positions
CREATE TABLE sys_post (
    id          BIGSERIAL   PRIMARY KEY,
    post_code   VARCHAR(64)  NOT NULL,
    post_name   VARCHAR(128) NOT NULL,
    order_num   INTEGER     NOT NULL DEFAULT 0,
    status      VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
    remark      VARCHAR(512),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_sys_post_code UNIQUE (post_code)
);
