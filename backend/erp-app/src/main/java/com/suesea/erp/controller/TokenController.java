package com.suesea.erp.controller;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.suesea.erp.auth.rbac.PlatformPrincipal;
import com.suesea.erp.auth.token.ApiTokenService;
import com.suesea.erp.dto.ApiResponse;
import com.suesea.erp.dto.ApiResponseFactory;
import com.suesea.erp.dto.PageResponse;
import com.suesea.erp.dto.TokenCreateRequest;
import com.suesea.erp.dto.TokenCreateResponse;
import com.suesea.erp.dto.TokenExpirationUpdateRequest;
import com.suesea.erp.dto.TokenSummaryResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.validation.annotation.Validated;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Set;

/**
 * Self-service API token management endpoints for authenticated users.
 */
@RestController
@Validated
@RequestMapping("/api/v1/tokens")
public class TokenController extends BaseApiController {

    /** ★ 自助签发的 token 只允许这两个 scope；管理类 scope（token:manage）不允许自签。 */
    private static final Set<String> SELF_SERVICE_SCOPES = Set.of("read", "write");

    private final ApiTokenService apiTokenService;
    private final ObjectMapper objectMapper;

    public TokenController(ApiTokenService apiTokenService, ApiResponseFactory responseFactory, ObjectMapper objectMapper) {
        super(responseFactory);
        this.apiTokenService = apiTokenService;
        this.objectMapper = objectMapper;
    }

    @PostMapping
    public ApiResponse<TokenCreateResponse> create(
            @AuthenticationPrincipal PlatformPrincipal principal,
            @Valid @RequestBody TokenCreateRequest request) {
        String scopeJson;
        if (request.scopes() == null || request.scopes().isEmpty()) {
            scopeJson = "[\"read\",\"write\"]";
        } else {
            // ★ scope 白名单：只允许 read / write 这两个自助 scope。
            //   管理类 scope（如 token:manage）由后端策略内部控制，绝不允许用户自签，
            //   否则用户可给自己签发带 token:manage 的 token 绕过 scope 门禁
            //   （见 code-review-2026-12-31.md #6）。
            List<String> allowed = request.scopes().stream()
                    .filter(scope -> scope != null && SELF_SERVICE_SCOPES.contains(scope.trim()))
                    .map(String::trim)
                    .distinct()
                    .toList();
            scopeJson = allowed.isEmpty() ? "[\"read\",\"write\"]" : serializeScopes(allowed);
        }

        var result = apiTokenService.rotateToken(principal.userId(), request.name(), scopeJson, request.expiresAt());
        return ok("response.success.created", new TokenCreateResponse(
                result.rawToken(),
                result.entity().getId(),
                result.entity().getName(),
                result.entity().getTokenPrefix(),
                formatInstant(result.entity().getCreatedAt()),
                formatInstant(result.entity().getExpiresAt())
        ));
    }

    @GetMapping
    public ApiResponse<PageResponse<TokenSummaryResponse>> list(
            @AuthenticationPrincipal PlatformPrincipal principal,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "10") @Min(1) @Max(100) int size) {
        var tokens = apiTokenService.listActiveTokens(principal.userId(), page, size);
        var result = tokens.map(t -> new TokenSummaryResponse(
            t.getId(),
            t.getName(),
            t.getTokenPrefix(),
            formatInstant(t.getCreatedAt()),
            formatInstant(t.getExpiresAt()),
            formatInstant(t.getLastUsedAt())
        ));
        return ok("response.success.read", PageResponse.from(result));
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> revoke(
            @AuthenticationPrincipal PlatformPrincipal principal,
            @PathVariable Long id) {
        apiTokenService.revokeToken(id, principal.userId());
        // ★ 统一响应包：不再返回 204 空体（违反 {code,msg,data,...} 约定，见 code-review-2026-12-31.md #8）
        return ok("response.success.deleted", null);
    }

    @PutMapping("/{id}/expiration")
    public ApiResponse<TokenSummaryResponse> updateExpiration(
            @AuthenticationPrincipal PlatformPrincipal principal,
            @PathVariable Long id,
            @RequestBody TokenExpirationUpdateRequest request) {
        var token = apiTokenService.updateExpiration(id, principal.userId(), request.expiresAt());
        return ok("response.success.updated", new TokenSummaryResponse(
                token.getId(),
                token.getName(),
                token.getTokenPrefix(),
                formatInstant(token.getCreatedAt()),
                formatInstant(token.getExpiresAt()),
                formatInstant(token.getLastUsedAt())
        ));
    }

    private String formatInstant(Instant value) {
        return value == null ? "" : value.toString();
    }

    private String serializeScopes(List<String> scopes) {
        try {
            return objectMapper.writeValueAsString(scopes);
        } catch (JsonProcessingException e) {
            return "[\"read\",\"write\"]";
        }
    }
}
