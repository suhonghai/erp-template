-- ★ 通用附件表
--
-- 只存元数据，二进制走 skillhub-storage 的 ObjectStorageService
-- （默认本地磁盘 STORAGE_BASE_PATH，配了 S3 就走 S3）。
--
-- 为什么单独建表而不是复用业务字段：附件要被多个业务模块引用
-- （公告插图、商品图片、单据附件…），统一一张表 + 统一的下载地址
-- /api/v1/attachments/{id} 才能做到「同源、带 Session Cookie」。

CREATE TABLE sys_attachment (
    id            BIGSERIAL    PRIMARY KEY,
    file_key      VARCHAR(255) NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    content_type  VARCHAR(128),
    file_size     BIGINT       NOT NULL DEFAULT 0,
    uploaded_by   VARCHAR(128),
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_sys_attachment_key UNIQUE (file_key)
);

CREATE INDEX idx_sys_attachment_created_at ON sys_attachment (created_at DESC);
CREATE INDEX idx_sys_attachment_uploaded_by ON sys_attachment (uploaded_by);
