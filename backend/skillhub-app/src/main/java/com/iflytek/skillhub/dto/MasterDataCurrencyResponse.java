package com.iflytek.skillhub.dto;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Master data currency detail returned by the admin console.
 */
public record MasterDataCurrencyResponse(
        Long id,
        String currencyCode,
        String currencyName,
        String symbol,
        BigDecimal exchangeRate,
        String status,
        Instant createdAt
) {
}
