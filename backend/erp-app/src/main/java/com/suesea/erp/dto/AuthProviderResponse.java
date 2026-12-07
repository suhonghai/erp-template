package com.suesea.erp.dto;

public record AuthProviderResponse(
        String id,
        String name,
        String authorizationUrl
) {}
