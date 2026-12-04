package com.iflytek.skillhub.dto;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

import java.math.BigDecimal;

/**
 * Create / update payload for a master data currency.
 */
public record MasterDataCurrencyRequest(
        @NotBlank(message = "{validation.masterdata.currencyCode.notBlank}")
        String currencyCode,
        @NotBlank(message = "{validation.masterdata.currencyName.notBlank}")
        String currencyName,
        String symbol,
        @Digits(integer = 12, fraction = 6, message = "{validation.masterdata.exchangeRate.digits}")
        BigDecimal exchangeRate,
        @Pattern(regexp = "^[01]$", message = "{validation.masterdata.status.pattern}")
        String status
) {
}
