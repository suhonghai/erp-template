-- ERP master data: currencies
CREATE TABLE sys_md_currency (
    id            BIGSERIAL PRIMARY KEY,
    currency_code VARCHAR(8)   NOT NULL UNIQUE,   -- CNY / USD
    currency_name VARCHAR(32)  NOT NULL,
    symbol        VARCHAR(8)   NULL,
    exchange_rate NUMERIC(18,6) NOT NULL DEFAULT 1,
    status        VARCHAR(16)  NOT NULL DEFAULT '1',
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);
