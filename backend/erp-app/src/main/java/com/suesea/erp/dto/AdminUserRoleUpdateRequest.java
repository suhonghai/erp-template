package com.suesea.erp.dto;

import jakarta.validation.constraints.NotBlank;

public record AdminUserRoleUpdateRequest(
        @NotBlank(message = "{error.badRequest}")
        String role
) {
}
