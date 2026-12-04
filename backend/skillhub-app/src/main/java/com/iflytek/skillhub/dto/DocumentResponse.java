package com.iflytek.skillhub.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/**
 * Representation of a generic document header.
 */
public record DocumentResponse(
        Long id,
        String docType,
        String docNo,
        LocalDate docDate,
        Long partnerId,
        String partnerName,
        BigDecimal totalAmount,
        BigDecimal taxAmount,
        String status,
        String statusText,
        String remark,
        String createdBy,
        Instant createdAt,
        Instant updatedAt
) {
}
