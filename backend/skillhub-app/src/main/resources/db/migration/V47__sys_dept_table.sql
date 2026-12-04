-- ERP organization departments (self-referencing tree)
CREATE TABLE sys_dept (
    id          BIGSERIAL   PRIMARY KEY,
    parent_id   VARCHAR(64),
    dept_code   VARCHAR(64)  NOT NULL,
    dept_name   VARCHAR(128) NOT NULL,
    order_num   INTEGER     NOT NULL DEFAULT 0,
    status      VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_sys_dept_code UNIQUE (dept_code)
);

CREATE INDEX idx_sys_dept_parent_id ON sys_dept(parent_id);
