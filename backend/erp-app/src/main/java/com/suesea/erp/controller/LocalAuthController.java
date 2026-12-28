package com.suesea.erp.controller;

import com.suesea.erp.auth.local.LocalAuthService;
import com.suesea.erp.auth.local.PasswordResetService;
import com.suesea.erp.auth.exception.AuthFlowException;
import com.suesea.erp.auth.rbac.PlatformPrincipal;
import com.suesea.erp.auth.rbac.RbacService;
import com.suesea.erp.auth.session.PlatformSessionService;
import com.suesea.erp.dto.ApiResponse;
import com.suesea.erp.dto.ApiResponseFactory;
import com.suesea.erp.dto.AuthMeResponse;
import com.suesea.erp.dto.ChangePasswordRequest;
import com.suesea.erp.dto.LocalLoginRequest;
import com.suesea.erp.dto.LocalRegisterRequest;
import com.suesea.erp.dto.PasswordResetConfirmRequest;
import com.suesea.erp.dto.PasswordResetRequestDto;
import com.suesea.erp.exception.UnauthorizedException;
import com.suesea.erp.metrics.ErpMetrics;
import com.suesea.erp.ratelimit.ClientIpResolver;
import com.suesea.erp.service.CaptchaService;
import com.suesea.erp.service.PlatformSessionInvalidationService;
import com.suesea.erp.ratelimit.RateLimit;
import com.suesea.erp.security.AuthFailureThrottleService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * HTTP endpoints for local account registration, login, and password changes.
 */
@RestController
@RequestMapping("/api/v1/auth/local")
public class LocalAuthController extends BaseApiController {

    private final LocalAuthService localAuthService;
    private final ErpMetrics erpMetrics;
    private final PlatformSessionService platformSessionService;
    private final AuthFailureThrottleService authFailureThrottleService;
    private final PasswordResetService passwordResetService;
    private final CaptchaService captchaService;
    private final RbacService rbacService;
    private final ClientIpResolver clientIpResolver;
    private final PlatformSessionInvalidationService sessionInvalidationService;
    private final boolean captchaEnabled;

    public LocalAuthController(ApiResponseFactory responseFactory,
                               LocalAuthService localAuthService,
                               ErpMetrics erpMetrics,
                               PlatformSessionService platformSessionService,
                               AuthFailureThrottleService authFailureThrottleService,
                               PasswordResetService passwordResetService,
                               CaptchaService captchaService,
                               RbacService rbacService,
                               ClientIpResolver clientIpResolver,
                               PlatformSessionInvalidationService sessionInvalidationService,
                               @Value("${erp.auth.captcha.enabled:true}") boolean captchaEnabled) {
        super(responseFactory);
        this.localAuthService = localAuthService;
        this.erpMetrics = erpMetrics;
        this.platformSessionService = platformSessionService;
        this.authFailureThrottleService = authFailureThrottleService;
        this.passwordResetService = passwordResetService;
        this.captchaService = captchaService;
        this.rbacService = rbacService;
        this.clientIpResolver = clientIpResolver;
        this.sessionInvalidationService = sessionInvalidationService;
        this.captchaEnabled = captchaEnabled;
    }

    @PostMapping("/register")
    @RateLimit(category = "auth-register", authenticated = 10, anonymous = 5, windowSeconds = 300)
    public ApiResponse<AuthMeResponse> register(@Valid @RequestBody LocalRegisterRequest request,
                                                HttpServletRequest httpRequest) {
        PlatformPrincipal principal = localAuthService.register(request.username(), request.password(), request.email());
        erpMetrics.incrementUserRegister();
        platformSessionService.establishSession(principal, httpRequest);
        return ok("response.success.created",
                AuthMeResponse.from(principal, rbacService.getUserPermissions(principal.userId())));
    }

    @PostMapping("/login")
    @RateLimit(category = "auth-local-login", authenticated = 20, anonymous = 10, windowSeconds = 60)
    public ApiResponse<AuthMeResponse> login(@Valid @RequestBody LocalLoginRequest request,
                                             HttpServletRequest httpRequest) {
        authFailureThrottleService.assertAllowed("local", request.username(), resolveClientIp(httpRequest));
        verifyCaptcha(request);
        PlatformPrincipal principal;
        try {
            principal = localAuthService.login(request.username(), request.password());
        } catch (AuthFlowException ex) {
            if (HttpStatus.UNAUTHORIZED.equals(ex.getStatus())) {
                authFailureThrottleService.recordFailure("local", request.username(), resolveClientIp(httpRequest));
            }
            erpMetrics.recordLocalLogin(false);
            throw ex;
        } catch (RuntimeException ex) {
            erpMetrics.recordLocalLogin(false);
            throw ex;
        }
        authFailureThrottleService.resetIdentifier("local", request.username());
        erpMetrics.recordLocalLogin(true);
        platformSessionService.establishSession(principal, httpRequest);
        return ok("response.success.read",
                AuthMeResponse.from(principal, rbacService.getUserPermissions(principal.userId())));
    }

    @PostMapping("/change-password")
    @RateLimit(category = "auth-change-password", authenticated = 5, anonymous = 20, windowSeconds = 300)
    public ApiResponse<Void> changePassword(@AuthenticationPrincipal PlatformPrincipal principal,
                                            @Valid @RequestBody ChangePasswordRequest request) {
        if (principal == null) {
            throw new UnauthorizedException("error.auth.required");
        }
        localAuthService.changePassword(principal.userId(), request.currentPassword(), request.newPassword());
        // 改密后作废该用户的其他会话（保留当前会话）
        sessionInvalidationService.invalidateOtherSessionsOf(principal.userId());
        return ok("response.success.updated", null);
    }

    @PostMapping("/password-reset/request")
    @RateLimit(category = "auth-password-reset-request", authenticated = 8, anonymous = 5, windowSeconds = 300)
    public ApiResponse<Void> requestPasswordReset(@Valid @RequestBody PasswordResetRequestDto request) {
        passwordResetService.requestPasswordReset(request.email());
        return ok("response.auth.password.reset.requested", null);
    }

    @PostMapping("/password-reset/confirm")
    @RateLimit(category = "auth-password-reset-confirm", authenticated = 10, anonymous = 10, windowSeconds = 300)
    public ApiResponse<Void> confirmPasswordReset(@Valid @RequestBody PasswordResetConfirmRequest request) {
        passwordResetService.confirmPasswordReset(request.email(), request.code(), request.newPassword());
        return ok("response.auth.password.reset.confirmed", null);
    }

    /**
     * Validates the captcha answer. Missing fields are rejected too — the check
     * can only be disabled through the controlled {@code erp.auth.captcha.enabled}
     * switch (defaults to true outside local/test profiles).
     */
    private void verifyCaptcha(LocalLoginRequest request) {
        if (!captchaEnabled) {
            return;
        }
        captchaService.verify(request.captchaId(), request.captcha());
    }

    private String resolveClientIp(HttpServletRequest request) {
        return clientIpResolver.resolve(request);
    }
}
