package com.iflytek.skillhub.dto;

import java.time.Instant;

/**
 * Read model of one entry of the approval audit trail.
 */
public record ApprovalRecordResponse(
        Long id,
        String nodeName,
        String approverName,
        String action,
        String comment,
        Instant actedAt
) {
}
