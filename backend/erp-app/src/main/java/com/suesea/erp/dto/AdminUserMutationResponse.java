package com.suesea.erp.dto;

public record AdminUserMutationResponse(
        String userId,
        String role,
        String status
) {
}
