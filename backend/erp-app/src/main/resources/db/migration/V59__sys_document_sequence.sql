-- Generic document engine: numbering rules
-- last_period remembers the reset bucket of the current counter (20261204 for a
-- daily rule, 202612 for a monthly one) so that the counter restarts exactly
-- once per period.
CREATE TABLE sys_document_sequence (
    id            BIGSERIAL PRIMARY KEY,
    doc_type      VARCHAR(64)  NOT NULL UNIQUE,
    prefix        VARCHAR(16)  NOT NULL,
    date_format   VARCHAR(16)  NOT NULL DEFAULT 'yyyyMMdd',
    seq_length    INT          NOT NULL DEFAULT 4,
    reset_cycle   VARCHAR(16)  NOT NULL DEFAULT 'DAY',
    current_seq   BIGINT       NOT NULL DEFAULT 0,
    last_period   VARCHAR(16)  NULL,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);
