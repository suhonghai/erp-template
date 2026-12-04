-- ERP announcements
CREATE TABLE sys_notice (
    id            BIGSERIAL   PRIMARY KEY,
    title         VARCHAR(200) NOT NULL,
    notice_type   VARCHAR(32),
    content       TEXT,
    status        VARCHAR(16) NOT NULL DEFAULT 'DRAFT',
    published_at  TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sys_notice_status ON sys_notice(status, created_at DESC);
