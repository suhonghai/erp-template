package com.suesea.erp.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Local login payload.
 *
 * <p>The captcha fields are optional: when both are absent the captcha check
 * is skipped so existing clients keep working.
 */
public record LocalLoginRequest(
    @NotBlank(message = "{validation.auth.local.username.notBlank}")
    String username,
    @NotBlank(message = "{validation.auth.local.password.notBlank}")
    String password,
    String captchaId,
    String captcha
) {}
