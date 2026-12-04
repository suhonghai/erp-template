package com.iflytek.skillhub.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Payload for creating or updating a platform role.
 */
public record SysRoleRequest(
        @NotBlank(message = "{validation.sys.roleCode.notBlank}")
        String roleCode,
        @NotBlank(message = "{validation.sys.roleName.notBlank}")
        String roleName,
        String description,
        String status
) {
}
