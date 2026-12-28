package com.suesea.erp.controller;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.suesea.erp.auth.exception.AuthFlowException;
import com.suesea.erp.auth.local.LocalAuthService;
import com.suesea.erp.auth.local.PasswordResetService;
import com.suesea.erp.auth.rbac.PlatformPrincipal;
import com.suesea.erp.domain.namespace.NamespaceMemberRepository;
import com.suesea.erp.exception.CaptchaValidationException;
import com.suesea.erp.metrics.ErpMetrics;
import com.suesea.erp.security.AuthFailureThrottleService;
import com.suesea.erp.service.CaptchaService;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.http.MediaType;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
// ★ 测试 profile 默认关闭图形验证码（application-test.yml），
//   而这个用例类测的正是验证码分支 —— 这里显式打开。
@TestPropertySource(properties = "erp.auth.captcha.enabled=true")
class LocalAuthControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private LocalAuthService localAuthService;

    @MockitoBean
    private NamespaceMemberRepository namespaceMemberRepository;

    @MockitoBean
    private ErpMetrics erpMetrics;

    @MockitoBean
    private AuthFailureThrottleService authFailureThrottleService;

    @MockitoBean
    private PasswordResetService passwordResetService;

    @MockitoBean
    private CaptchaService captchaService;

    @Test
    void login_returnsCurrentUserEnvelope() throws Exception {
        PlatformPrincipal principal = new PlatformPrincipal(
            "usr_1",
            "alice",
            "alice@example.com",
            "",
            "local",
            Set.of("SUPER_ADMIN")
        );
        given(localAuthService.login("alice", "Abcd123!")).willReturn(principal);

        mockMvc.perform(post("/api/v1/auth/local/login")
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"username":"alice","password":"Abcd123!"}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.code").value(0))
            .andExpect(jsonPath("$.data.userId").value("usr_1"))
            .andExpect(jsonPath("$.data.oauthProvider").value("local"));
        verify(erpMetrics).recordLocalLogin(true);
        verify(erpMetrics, never()).recordLocalLogin(false);
        verify(authFailureThrottleService).resetIdentifier("local", "alice");
    }

    @Test
    void login_withCaptchaFields_validatesCaptcha() throws Exception {
        PlatformPrincipal principal = new PlatformPrincipal(
            "usr_1",
            "alice",
            "alice@example.com",
            "",
            "local",
            Set.of("SUPER_ADMIN")
        );
        given(localAuthService.login("alice", "Abcd123!")).willReturn(principal);

        mockMvc.perform(post("/api/v1/auth/local/login")
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"username":"alice","password":"Abcd123!","captchaId":"cid-1","captcha":"ABCD"}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.code").value(0));

        verify(captchaService).verify("cid-1", "ABCD");
    }

    @Test
    void login_withInvalidCaptcha_returns400() throws Exception {
        willThrow(new CaptchaValidationException("验证码错误或已过期"))
            .given(captchaService).verify("cid-1", "WRONG");

        mockMvc.perform(post("/api/v1/auth/local/login")
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"username":"alice","password":"Abcd123!","captchaId":"cid-1","captcha":"WRONG"}
                    """))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value(400))
            .andExpect(jsonPath("$.msg").value("验证码错误或已过期"));

        verify(localAuthService, never()).login(anyString(), anyString());
    }

    @Test
    void login_withoutCaptchaFields_skipsCaptchaValidation() throws Exception {
        PlatformPrincipal principal = new PlatformPrincipal(
            "usr_1",
            "alice",
            "alice@example.com",
            "",
            "local",
            Set.of("SUPER_ADMIN")
        );
        given(localAuthService.login("alice", "Abcd123!")).willReturn(principal);

        mockMvc.perform(post("/api/v1/auth/local/login")
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"username":"alice","password":"Abcd123!"}
                    """))
            .andExpect(status().isOk());

        verify(captchaService, never()).verify(anyString(), anyString());
    }

    @Test
    void register_returnsCreatedEnvelope() throws Exception {
        PlatformPrincipal principal = new PlatformPrincipal(
            "usr_2",
            "bob",
            "bob@example.com",
            "",
            "local",
            Set.of()
        );
        given(localAuthService.register("bob", "Abcd123!", "bob@example.com")).willReturn(principal);

        mockMvc.perform(post("/api/v1/auth/local/register")
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"username":"bob","password":"Abcd123!","email":"bob@example.com"}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.code").value(0))
            .andExpect(jsonPath("$.data.displayName").value("bob"));
        verify(erpMetrics).incrementUserRegister();
    }

    @Test
    void register_rejectsInvalidEmailFormat() throws Exception {
        given(localAuthService.register("bob", "Abcd123!", "not-an-email"))
            .willThrow(new AuthFlowException(HttpStatus.BAD_REQUEST, "validation.auth.local.email.invalid"));

        mockMvc.perform(post("/api/v1/auth/local/register")
                .with(csrf())
                .header("Accept-Language", "zh-CN")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"username":"bob","password":"Abcd123!","email":"not-an-email"}
                    """))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value(400));

        // ★ 校验现在在 **DTO 层**生效（@Email），service 零交互 ——
        //   升级前 Spring Boot 3.2.3 的 classpath 里没有 Hibernate Validator，
        //   这些注解是空转的，非法邮箱会一路走到 service 才被拦。
        //   现在的断言更强：验证非法入参在到达 service **之前**就被挡住。
        verify(localAuthService, never()).register(anyString(), anyString(), anyString());
    }

    @Test
    void register_rejectsBlankEmail() throws Exception {
        given(localAuthService.register("bob", "Abcd123!", " "))
            .willThrow(new AuthFlowException(HttpStatus.BAD_REQUEST, "validation.auth.local.email.notBlank"));

        mockMvc.perform(post("/api/v1/auth/local/register")
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"username":"bob","password":"Abcd123!","email":" "}
                    """))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value(400));

        // ★ 同上：@NotBlank 在 DTO 层生效，service 零交互
        verify(localAuthService, never()).register(anyString(), anyString(), anyString());
    }

    @Test
    void login_failure_recordsFailureMetric() throws Exception {
        given(localAuthService.login("alice", "wrong"))
            .willThrow(new AuthFlowException(HttpStatus.UNAUTHORIZED, "error.auth.local.invalidCredentials"));

        mockMvc.perform(post("/api/v1/auth/local/login")
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"username":"alice","password":"wrong"}
                    """))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.code").value(401));
        verify(authFailureThrottleService).recordFailure("local", "alice", "127.0.0.1");
        verify(erpMetrics).recordLocalLogin(false);
        verify(erpMetrics, never()).recordLocalLogin(true);
    }

    @Test
    void changePassword_requiresAuthentication() throws Exception {
        mockMvc.perform(post("/api/v1/auth/local/change-password")
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"currentPassword":"old","newPassword":"Newpass123!"}
                    """))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.code").value(401));
    }

    @Test
    void changePassword_withAuthentication_returnsUpdated() throws Exception {
        PlatformPrincipal principal = new PlatformPrincipal(
            "usr_3",
            "carol",
            "carol@example.com",
            "",
            "local",
            Set.of("SUPER_ADMIN")
        );
        var auth = new UsernamePasswordAuthenticationToken(
            principal,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_SUPER_ADMIN"))
        );

        mockMvc.perform(post("/api/v1/auth/local/change-password")
                .with(authentication(auth))
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"currentPassword":"old","newPassword":"Newpass123!"}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.code").value(0));
    }

    @Test
    void requestPasswordReset_returnsGenericSuccessEnvelope() throws Exception {
        mockMvc.perform(post("/api/v1/auth/local/password-reset/request")
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email":"alice@example.com"}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.code").value(0));

        verify(passwordResetService).requestPasswordReset("alice@example.com");
    }

    @Test
    void requestPasswordReset_rejectsInvalidEmailFormat() throws Exception {
        willThrow(new AuthFlowException(HttpStatus.BAD_REQUEST, "validation.auth.password.reset.email.invalid"))
            .given(passwordResetService).requestPasswordReset("alice");

        mockMvc.perform(post("/api/v1/auth/local/password-reset/request")
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email":"alice"}
                    """))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value(400));

        // ★ 同上：@Email 在 DTO 层生效，service 零交互
        verify(passwordResetService, never()).requestPasswordReset(anyString());
    }

    @Test
    void confirmPasswordReset_returnsUpdatedEnvelope() throws Exception {
        mockMvc.perform(post("/api/v1/auth/local/password-reset/confirm")
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email":"alice@example.com","code":"123456","newPassword":"Abcd123!"}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.code").value(0));

        verify(passwordResetService).confirmPasswordReset("alice@example.com", "123456", "Abcd123!");
    }

    @Test
    void confirmPasswordReset_rejectsInvalidEmailFormat() throws Exception {
        willThrow(new AuthFlowException(HttpStatus.BAD_REQUEST, "validation.auth.password.reset.email.invalid"))
            .given(passwordResetService).confirmPasswordReset("alice", "123456", "Abcd123!");

        mockMvc.perform(post("/api/v1/auth/local/password-reset/confirm")
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email":"alice","code":"123456","newPassword":"Abcd123!"}
                    """))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value(400));

        // ★ 同上：@Email 在 DTO 层生效，service 零交互
        verify(passwordResetService, never()).confirmPasswordReset(anyString(), anyString(), anyString());
    }

}
