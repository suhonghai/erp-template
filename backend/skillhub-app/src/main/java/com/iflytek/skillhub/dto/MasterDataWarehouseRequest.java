package com.iflytek.skillhub.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/**
 * Create / update payload for a master data warehouse.
 */
public record MasterDataWarehouseRequest(
        @NotBlank(message = "{validation.masterdata.warehouseCode.notBlank}")
        String warehouseCode,
        @NotBlank(message = "{validation.masterdata.warehouseName.notBlank}")
        String warehouseName,
        String address,
        String manager,
        String phone,
        @Pattern(regexp = "^[01]$", message = "{validation.masterdata.status.pattern}")
        String status,
        String remark
) {
}
