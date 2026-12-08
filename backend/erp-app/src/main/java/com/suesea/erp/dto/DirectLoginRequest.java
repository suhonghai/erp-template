package com.suesea.erp.dto;

import jakarta.validation.constraints.NotBlank;

public record DirectLoginRequest(
    @NotBlank(message = "{validation.auth.direct.provider.notBlank}")
    String provider,
    @NotBlank(message = "{validation.auth.local.username.notBlank}")
    String username,
    @NotBlank(message = "{validation.auth.local.password.notBlank}")
    String password
) {}
