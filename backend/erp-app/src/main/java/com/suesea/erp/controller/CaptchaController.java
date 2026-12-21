package com.suesea.erp.controller;

import com.suesea.erp.dto.ApiResponse;
import com.suesea.erp.dto.ApiResponseFactory;
import com.suesea.erp.dto.CaptchaResponse;
import com.suesea.erp.service.CaptchaService;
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
