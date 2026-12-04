package com.iflytek.skillhub.dto;

import jakarta.validation.constraints.NotNull;

import java.util.List;

/**
 * Payload for replacing the permission codes bound to a role.
 */
public record SysRolePermissionsRequest(
        @NotNull(message = "{validation.sys.rolePermissions.notNull}")
        List<String> permissions
) {
}
