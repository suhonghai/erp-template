package com.iflytek.skillhub.dto;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

import java.math.BigDecimal;

/**
 * Create / update payload for a master data partner (customer or supplier).
 */
public record MasterDataPartnerRequest(
        @NotBlank(message = "{validation.masterdata.partnerCode.notBlank}")
        String partnerCode,
        @NotBlank(message = "{validation.masterdata.partnerName.notBlank}")
        String partnerName,
        @NotBlank(message = "{validation.masterdata.partnerType.notBlank}")
        @Pattern(regexp = "^[CS]$", message = "{validation.masterdata.partnerType.pattern}")
        String partnerType,
        String contact,
        String phone,
        String email,
        String address,
        String taxNo,
        @Digits(integer = 16, fraction = 2, message = "{validation.masterdata.creditLimit.digits}")
        BigDecimal creditLimit,
        @Pattern(regexp = "^[01]$", message = "{validation.masterdata.status.pattern}")
        String status,
        String remark
) {
}
