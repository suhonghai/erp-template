package com.iflytek.skillhub.exception;

/**
 * Raised when a submitted captcha answer is wrong, expired, or unknown.
 *
 * <p>The message is rendered verbatim so the login page always shows the same
 * Chinese hint regardless of the request locale.
 */
public class CaptchaValidationException extends RuntimeException {

    public CaptchaValidationException(String message) {
        super(message);
    }
}
