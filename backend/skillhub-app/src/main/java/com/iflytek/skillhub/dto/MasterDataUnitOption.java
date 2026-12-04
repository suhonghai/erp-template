package com.iflytek.skillhub.dto;

/**
 * Lightweight unit option used to populate drop-down selectors.
 */
public record MasterDataUnitOption(
        Long id,
        String unitCode,
        String unitName
) {
}
