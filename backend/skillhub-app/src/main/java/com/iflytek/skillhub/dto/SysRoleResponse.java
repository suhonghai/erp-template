package com.iflytek.skillhub.dto;

import java.time.Instant;

/**
 * Role summary returned by the ERP role management console.
 */
public record SysRoleResponse(
        Long id,
        String roleCode,
        String roleName,
        String description,
        String status,
        long userCount,
        Instant createdAt
) {
}
