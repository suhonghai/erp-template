package com.iflytek.skillhub.dto;

/**
 * Lightweight currency option used to populate drop-down selectors.
 */
public record MasterDataCurrencyOption(
        Long id,
        String currencyCode,
        String currencyName
) {
}
