package com.iflytek.skillhub.dto;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

import java.math.BigDecimal;

/**
 * Create / update payload for a master data item (goods / material).
 */
public record MasterDataItemRequest(
        @NotBlank(message = "{validation.masterdata.itemCode.notBlank}")
        String itemCode,
        @NotBlank(message = "{validation.masterdata.itemName.notBlank}")
        String itemName,
        String category,
        String unit,
        String spec,
        @Digits(integer = 16, fraction = 2, message = "{validation.masterdata.price.digits}")
        BigDecimal price,
        @Digits(integer = 4, fraction = 4, message = "{validation.masterdata.taxRate.digits}")
        BigDecimal taxRate,
        String barcode,
        @Pattern(regexp = "^[01]$", message = "{validation.masterdata.status.pattern}")
        String status,
        String remark
) {
}
