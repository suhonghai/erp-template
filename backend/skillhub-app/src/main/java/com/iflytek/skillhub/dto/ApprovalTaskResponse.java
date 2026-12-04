package com.iflytek.skillhub.dto;

import java.time.Instant;

/**
 * Read model of one entry of the "my tasks" inbox.
 */
public record ApprovalTaskResponse(
        Long instanceId,
        String docType,
        Long docId,
        String docNo,
        String title,
        String nodeName,
        String approverRole,
        Instant submittedAt,
        String submittedBy
) {
}
