package com.iflytek.skillhub.dto;

import jakarta.validation.constraints.NotBlank;

public record AdminUserCreateRequest(
        @NotBlank(message = "{validation.auth.local.username.notBlank}")
        String username,
        @NotBlank(message = "{validation.auth.local.email.notBlank}")
        String email,
        @NotBlank(message = "{validation.auth.local.password.notBlank}")
        String password,
        String role,
        String displayName
) {
}
