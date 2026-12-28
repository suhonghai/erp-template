package com.suesea.erp.exception;

import com.suesea.erp.auth.exception.AuthFlowException;
import com.suesea.erp.auth.rbac.PlatformPrincipal;
import com.suesea.erp.dto.ApiResponse;
import com.suesea.erp.dto.ApiResponseFactory;
import com.suesea.erp.domain.shared.exception.LocalizedDomainException;
import com.suesea.erp.domain.shared.exception.LocalizedMessage;
import com.suesea.erp.metrics.ErpMetrics;
import com.suesea.erp.security.SensitiveLogSanitizer;
import com.suesea.erp.storage.StorageAccessException;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.async.AsyncRequestTimeoutException;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * Translates application, domain, auth, and infrastructure exceptions into the platform's JSON API
 * error envelope.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger logger = LoggerFactory.getLogger(GlobalExceptionHandler.class);
    private final ApiResponseFactory apiResponseFactory;
    private final SensitiveLogSanitizer sensitiveLogSanitizer;
    private final ErpMetrics metrics;

    public GlobalExceptionHandler(ApiResponseFactory apiResponseFactory,
                                  SensitiveLogSanitizer sensitiveLogSanitizer,
                                  ErpMetrics metrics) {
        this.apiResponseFactory = apiResponseFactory;
        this.sensitiveLogSanitizer = sensitiveLogSanitizer;
        this.metrics = metrics;
    }

    @ExceptionHandler(LocalizedException.class)
    public ResponseEntity<ApiResponse<Void>> handleLocalizedError(LocalizedException ex, HttpServletRequest request) {
        return renderLocalizedError(ex, ex.status(), request);
    }

    @ExceptionHandler(AuthFlowException.class)
    public ResponseEntity<ApiResponse<Void>> handleAuthFlowException(AuthFlowException ex, HttpServletRequest request) {
        return renderLocalizedError(ex, ex.getStatus(), request);
    }

    @ExceptionHandler(LocalizedDomainException.class)
    public ResponseEntity<ApiResponse<Void>> handleLocalizedDomainException(LocalizedDomainException ex, HttpServletRequest request) {
        return renderLocalizedError(ex, HttpStatus.valueOf(ex.statusCode()), request);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiResponse<Void>> handleValidation(MethodArgumentNotValidException ex, HttpServletRequest request) {
        String msg = ex.getBindingResult().getFieldErrors().stream()
                .findFirst()
                .map(FieldError::getDefaultMessage)
                .orElseGet(() -> ex.getBindingResult().getAllErrors().stream()
                        .findFirst()
                        .map(error -> error.getDefaultMessage())
                        .orElse(null));
        logHandledException(HttpStatus.BAD_REQUEST, "validation.request.invalid", request);
        if (msg == null || msg.isBlank()) {
            return ResponseEntity.badRequest().body(apiResponseFactory.error(400, "error.badRequest"));
        }
        // ★ DTO 上的校验消息有三种写法，这里统一交给 messageSource 翻译：
        //   1) "{validation.xxx}" —— 带花括号的 key
        //   2) "validation.xxx"      —— 裸 key
        //   3) 硬编码文案（不推荐 —— 会破坏 i18n，英文环境也返回中文）
        // 剥掉花括号后按 key 翻译；翻译不出来时 error() 会回落成 key 本身，
        // 硬编码文案原样保留 —— 不会把内部 key 直接甩给用户。
        String messageCode = msg;
        if (messageCode.startsWith("{") && messageCode.endsWith("}")) {
            messageCode = messageCode.substring(1, messageCode.length() - 1);
        }
        return ResponseEntity.badRequest().body(apiResponseFactory.error(400, messageCode));
    }

    /**
     * 并发「先查后存」撞上数据库唯一约束（如注册时用户名/邮箱重复）：
     * 兜底转成 409 业务冲突，而不是 500。
     *
     * <p>★ 只有能确认是「唯一键冲突」且冲突列是 username / email 时才转 409；
     * 其它完整性冲突（外键、非空约束、其它业务唯一键）一律走 500 兜底 ——
     * 否则邮箱重复、FK 冲突都会被误报成「用户名已存在」。
     */
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ApiResponse<Void>> handleDataIntegrityViolation(DataIntegrityViolationException ex,
                                                                          HttpServletRequest request) {
        String messageCode = resolveIntegrityConflictCode(ex);
        if (messageCode == null) {
            // 认不出来的完整性冲突 → 走通用兜底（500），不误报成用户名冲突
            return handleGlobalException(ex, request);
        }
        logHandledException(HttpStatus.CONFLICT, messageCode, request);
        return ResponseEntity.status(HttpStatus.CONFLICT).body(apiResponseFactory.error(409, messageCode));
    }

    /**
     * 判断完整性冲突是不是「用户名/邮箱重复」，是则返回对应的消息 key，否则返回 {@code null}。
     */
    private String resolveIntegrityConflictCode(DataIntegrityViolationException ex) {
        String detail = collectExceptionDetail(ex);
        // 只认唯一键冲突：外键 / 非空 / check 约束的报错形态不一样
        boolean uniqueViolation = detail.contains("duplicate key")
                || detail.contains("unique constraint")
                || detail.contains("unique index")
                || detail.contains("unique violation")
                || detail.contains("violates unique")
                || detail.contains("primary key violation");
        if (!uniqueViolation) {
            return null;
        }
        if (detail.contains("username")) {
            return "error.auth.local.username.exists";
        }
        if (detail.contains("email")) {
            return "error.auth.local.email.exists";
        }
        // local_credential 表上的唯一冲突，只有命中 username / email 列才算「用户名/邮箱已存在」；
        // 其余（local_credential_pkey 主键冲突等）认不出来 → 交兜底 500，别误报成用户名冲突
        if (detail.contains("local_credential")
                && (detail.contains("username") || detail.contains("email"))) {
            return detail.contains("email")
                    ? "error.auth.local.email.exists"
                    : "error.auth.local.username.exists";
        }
        return null;
    }

    /** 把整条异常链的 message 拼起来（小写），供约束识别用。 */
    private String collectExceptionDetail(Throwable ex) {
        StringBuilder detail = new StringBuilder();
        Throwable current = ex;
        int depth = 0;
        while (current != null && depth++ < 10) {
            if (current.getMessage() != null) {
                detail.append(current.getMessage()).append('\n');
            }
            current = current.getCause();
        }
        return detail.toString().toLowerCase(Locale.ROOT);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ApiResponse<Void>> handleBadRequest(IllegalArgumentException ex, HttpServletRequest request) {
        logHandledException(HttpStatus.BAD_REQUEST, "error.badRequest", request);
        return ResponseEntity.badRequest().body(
                apiResponseFactory.error(400, "error.badRequest"));
    }

    @ExceptionHandler(CaptchaValidationException.class)
    public ResponseEntity<ApiResponse<Void>> handleCaptchaValidation(CaptchaValidationException ex,
                                                                     HttpServletRequest request) {
        logHandledException(HttpStatus.BAD_REQUEST, "error.captcha.invalid", request);
        return ResponseEntity.badRequest().body(
                apiResponseFactory.errorMessage(400, ex.getMessage()));
    }

    @ExceptionHandler(SecurityException.class)
    public ResponseEntity<ApiResponse<Void>> handleForbidden(SecurityException ex, HttpServletRequest request) {
        logHandledException(HttpStatus.FORBIDDEN, "error.forbidden", request);
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(
                apiResponseFactory.error(403, "error.forbidden"));
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiResponse<Void>> handleAccessDenied(AccessDeniedException ex, HttpServletRequest request) {
        logHandledException(HttpStatus.FORBIDDEN, "error.forbidden", request);
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(
                apiResponseFactory.error(403, "error.forbidden"));
    }

    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<ApiResponse<Void>> handleSessionInvalidated(
            IllegalStateException ex, HttpServletRequest request) {
        if (ex.getMessage() != null && ex.getMessage().contains("Session was invalidated")) {
            logHandledException(HttpStatus.UNAUTHORIZED, "error.session.expired", request);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(apiResponseFactory.error(401, "error.session.expired"));
        }
        throw ex;
    }

    @ExceptionHandler(StorageAccessException.class)
    public ResponseEntity<ApiResponse<Void>> handleStorageAccess(StorageAccessException ex, HttpServletRequest request) {
        metrics.incrementStorageAccessFailure(ex.getOperation());
        logger.warn(
                "Object storage unavailable [requestId={}, method={}, path={}, userId={}, operation={}, key={}]",
                MDC.get("requestId"),
                request.getMethod(),
                sensitiveLogSanitizer.sanitizeRequestTarget(request),
                resolveUserId(request),
                ex.getOperation(),
                ex.getKey(),
                ex
        );
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(
                apiResponseFactory.error(503, "error.storage.unavailable"));
    }

    @ExceptionHandler(AsyncRequestTimeoutException.class)
    public ResponseEntity<?> handleAsyncRequestTimeout(AsyncRequestTimeoutException ex, HttpServletRequest request) {
        String path = request.getRequestURI();
        if (path != null && path.endsWith("/sse")) {
            logger.debug("SSE timeout [requestId={}, path={}]", MDC.get("requestId"), path);
            return ResponseEntity.noContent().build();
        }

        logHandledException(HttpStatus.REQUEST_TIMEOUT, "error.request.timeout", request);
        return ResponseEntity.status(HttpStatus.REQUEST_TIMEOUT).body(
                apiResponseFactory.error(408, "error.request.timeout"));
    }

    /**
     * 未匹配到任何 Controller 的请求路径。
     *
     * <p>没有这个处理器的话，未知路径会掉进 {@link #handleGlobalException} 的兜底分支，
     * 统一返回 500 —— 「接口不存在」被伪装成「服务器炸了」。删掉某个模块的接口之后，
     * 老前端调这些路径会拿到 500，排查成本很高。这里显式回 404。
     */
    @ExceptionHandler({NoHandlerFoundException.class, NoResourceFoundException.class})
    public ResponseEntity<ApiResponse<Void>> handleNotFound(Exception ex, HttpServletRequest request) {
        logHandledException(HttpStatus.NOT_FOUND, "error.notFound", request);
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(
                apiResponseFactory.error(404, "error.notFound"));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiResponse<Void>> handleGlobalException(Exception ex, HttpServletRequest request) {
        logger.error(
                "Unhandled API exception [requestId={}, method={}, path={}, userId={}]",
                MDC.get("requestId"),
                request.getMethod(),
                sensitiveLogSanitizer.sanitizeRequestTarget(request),
                resolveUserId(request),
                ex
        );
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(
                apiResponseFactory.error(500, "error.internal"));
    }

    private void logHandledException(HttpStatus status, String messageCode, HttpServletRequest request) {
        logger.info(
                "API request failed [requestId={}, status={}, method={}, path={}, userId={}, code={}]",
                MDC.get("requestId"),
                status.value(),
                request.getMethod(),
                sensitiveLogSanitizer.sanitizeRequestTarget(request),
                resolveUserId(request),
                messageCode
        );
    }

    private ResponseEntity<ApiResponse<Void>> renderLocalizedError(LocalizedMessage error,
                                                                   HttpStatus status,
                                                                   HttpServletRequest request) {
        logHandledException(status, error.messageCode(), request);
        return ResponseEntity.status(status).body(
                apiResponseFactory.error(status.value(), error.messageCode(), error.messageArgs()));
    }

    private String resolveUserId(HttpServletRequest request) {
        if (!(request.getUserPrincipal() instanceof Authentication authentication)) {
            return "anonymous";
        }
        if (authentication.getPrincipal() instanceof PlatformPrincipal principal) {
            return principal.userId();
        }
        return authentication.getName();
    }
}
