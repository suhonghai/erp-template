package com.suesea.erp.dto;

import jakarta.validation.constraints.NotBlank;

public record AdminUserStatusUpdateRequest(
        @NotBlank(message = "{error.badRequest}")
        String status
) {
}
