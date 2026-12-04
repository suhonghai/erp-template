package com.iflytek.skillhub.dto;

import java.time.Instant;

/**
 * Master data unit of measure detail returned by the admin console.
 */
public record MasterDataUnitResponse(
        Long id,
        String unitCode,
        String unitName,
        String status,
        Instant createdAt
) {
}
