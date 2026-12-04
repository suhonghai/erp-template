package com.iflytek.skillhub.controller;

import com.iflytek.skillhub.dto.ApiResponse;
import com.iflytek.skillhub.dto.ApiResponseFactory;
import com.iflytek.skillhub.dto.CaptchaResponse;
import com.iflytek.skillhub.service.CaptchaService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Endpoint issuing the graphical captcha challenge shown on the login page.
 */
@RestController
@RequestMapping("/api/v1/auth/captcha")
public class CaptchaController extends BaseApiController {

    private final CaptchaService captchaService;

    public CaptchaController(CaptchaService captchaService, ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.captchaService = captchaService;
    }

    @GetMapping
    public ApiResponse<CaptchaResponse> captcha() {
        return ok("response.success.read", captchaService.generate());
    }
}
