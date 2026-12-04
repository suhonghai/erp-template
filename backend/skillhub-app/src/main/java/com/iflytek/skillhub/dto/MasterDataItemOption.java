package com.iflytek.skillhub.dto;

import java.math.BigDecimal;

/**
 * Lightweight item option used to populate drop-down selectors.
 */
public record MasterDataItemOption(
        Long id,
        String itemCode,
        String itemName,
        String unit,
        BigDecimal price
) {
}
