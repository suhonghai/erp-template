package com.iflytek.skillhub.dto;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Master data item detail returned by the admin console.
 */
public record MasterDataItemResponse(
        Long id,
        String itemCode,
        String itemName,
        String category,
        String unit,
        String spec,
        BigDecimal price,
        BigDecimal taxRate,
        String barcode,
        String status,
        String remark,
        Instant createdAt
) {
}
