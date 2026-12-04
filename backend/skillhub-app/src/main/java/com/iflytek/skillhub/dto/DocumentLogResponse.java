package com.iflytek.skillhub.dto;

import java.time.Instant;

/**
 * Representation of one document ledger entry.
 */
public record DocumentLogResponse(
        Long id,
        String action,
        String fromStatus,
        String toStatus,
        String operatorName,
        String remark,
        Instant operatedAt
) {
}
