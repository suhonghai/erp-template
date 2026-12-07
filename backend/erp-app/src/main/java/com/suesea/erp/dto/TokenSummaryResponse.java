package com.suesea.erp.dto;

public record TokenSummaryResponse(
        Long id,
        String name,
        String tokenPrefix,
        String createdAt,
        String expiresAt,
        String lastUsedAt
) {}
