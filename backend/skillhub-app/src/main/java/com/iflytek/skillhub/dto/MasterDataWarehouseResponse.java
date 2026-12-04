package com.iflytek.skillhub.dto;

import java.time.Instant;

/**
 * Master data warehouse detail returned by the admin console.
 */
public record MasterDataWarehouseResponse(
        Long id,
        String warehouseCode,
        String warehouseName,
        String address,
        String manager,
        String phone,
        String status,
        String remark,
        Instant createdAt
) {
}
