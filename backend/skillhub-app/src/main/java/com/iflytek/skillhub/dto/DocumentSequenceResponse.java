package com.iflytek.skillhub.dto;

import java.time.Instant;

/**
 * Representation of a document numbering rule.
 */
public record DocumentSequenceResponse(
        Long id,
        String docType,
        String prefix,
        String dateFormat,
        int seqLength,
        String resetCycle,
        long currentSeq,
        Instant createdAt,
        Instant updatedAt
) {
}
