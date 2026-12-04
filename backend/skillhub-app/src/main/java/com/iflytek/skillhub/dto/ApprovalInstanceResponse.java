package com.iflytek.skillhub.dto;

import java.time.Instant;

/**
 * Read model of an approval instance.
 */
public record ApprovalInstanceResponse(
        Long id,
        Long templateId,
        String docType,
        Long docId,
        String docNo,
        String title,
        Long currentNodeId,
        String currentNodeName,
        String status,
        String submittedBy,
        Instant submittedAt,
        Instant finishedAt
) {
}
