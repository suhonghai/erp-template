package com.suesea.erp.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Local login payload.
 *
 * <p>The captcha fields are required unless the controlled
 * {@code erp.auth.captcha.enabled} switch is turned off.
 */
public record LocalLoginRequest(
    @NotBlank(message = "{validation.auth.local.username.notBlank}")
    String username,
    @NotBlank(message = "{validation.auth.local.password.notBlank}")
    String password,
    String captchaId,
    String captcha
) {}
