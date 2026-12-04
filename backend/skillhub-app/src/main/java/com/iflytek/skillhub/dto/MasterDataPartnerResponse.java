package com.iflytek.skillhub.dto;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Master data partner detail returned by the admin console.
 */
public record MasterDataPartnerResponse(
        Long id,
        String partnerCode,
        String partnerName,
        String partnerType,
        String contact,
        String phone,
        String email,
        String address,
        String taxNo,
        BigDecimal creditLimit,
        String status,
        String remark,
        Instant createdAt
) {
}
