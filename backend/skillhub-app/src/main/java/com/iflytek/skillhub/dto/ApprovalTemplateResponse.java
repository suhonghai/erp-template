package com.iflytek.skillhub.dto;

import java.time.Instant;

/**
 * Read model of an approval template.
 */
public record ApprovalTemplateResponse(
        Long id,
        String code,
        String name,
        String docType,
        String status,
        String remark,
        int nodeCount,
        Instant createdAt
) {
}
