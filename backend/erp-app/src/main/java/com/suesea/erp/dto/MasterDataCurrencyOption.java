package com.suesea.erp.dto;

/**
 * Lightweight currency option used to populate drop-down selectors.
 */
public record MasterDataCurrencyOption(
        Long id,
        String currencyCode,
        String currencyName
) {
}
