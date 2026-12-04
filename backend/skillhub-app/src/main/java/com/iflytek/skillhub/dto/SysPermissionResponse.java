package com.iflytek.skillhub.dto;

/**
 * Permission catalog entry returned by the ERP permission management console.
 */
public record SysPermissionResponse(
        String code,
        String name,
        String group
) {
}
