package com.iflytek.skillhub.dto;

import java.math.BigDecimal;

/**
 * Payload of a single document line.
 *
 * <p>{@code lineNo} is optional: when it is missing the service assigns the
 * lines sequentially in the order they were submitted.
 */
public record DocumentItemRequest(
        Integer lineNo,
        Long itemId,
        String itemCode,
        String itemName,
        String unit,
        BigDecimal qty,
        BigDecimal price,
        BigDecimal taxRate,
        BigDecimal discount,
        String remark
) {
}
