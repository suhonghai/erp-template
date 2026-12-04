package com.iflytek.skillhub.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Local login payload.
 *
 * <p>The captcha fields are optional: when both are absent the captcha check
 * is skipped so existing clients keep working.
 */
public record LocalLoginRequest(
    @NotBlank(message = "用户名不能为空")
    String username,
    @NotBlank(message = "密码不能为空")
    String password,
    String captchaId,
    String captcha
) {}
