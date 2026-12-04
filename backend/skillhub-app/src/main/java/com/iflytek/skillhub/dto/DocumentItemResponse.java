package com.iflytek.skillhub.dto;

import java.math.BigDecimal;

/**
 * Representation of a generic document line.
 */
public record DocumentItemResponse(
        Long id,
        int lineNo,
        Long itemId,
        String itemCode,
        String itemName,
        String unit,
        BigDecimal qty,
        BigDecimal price,
        BigDecimal taxRate,
        BigDecimal discount,
        BigDecimal amount,
        String remark
) {
}
