package com.iflytek.skillhub.dto;

/**
 * Lightweight warehouse option used to populate drop-down selectors.
 */
public record MasterDataWarehouseOption(
        Long id,
        String warehouseCode,
        String warehouseName
) {
}
