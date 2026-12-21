package com.suesea.erp.dto;

import jakarta.validation.constraints.NotBlank;

public record SessionBootstrapRequest(
    @NotBlank(message = "{validation.auth.sessionBootstrap.provider.notBlank}")
    String provider
) {}
