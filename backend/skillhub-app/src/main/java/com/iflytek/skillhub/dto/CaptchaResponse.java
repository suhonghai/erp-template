package com.iflytek.skillhub.dto;

/**
 * Captcha challenge returned to the login page.
 *
 * @param captchaId identifier used to submit the answer back
 * @param image      Base64-encoded PNG (or SVG fallback) payload
 * @param imageType  {@code png} or {@code svg}
 * @param expiresIn  remaining validity in seconds
 */
public record CaptchaResponse(
        String captchaId,
        String image,
        String imageType,
        long expiresIn
) {
}
