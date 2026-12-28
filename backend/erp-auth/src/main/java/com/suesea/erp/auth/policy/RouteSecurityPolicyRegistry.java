package com.suesea.erp.auth.policy;

import java.util.List;
import java.util.Set;
import org.springframework.http.HttpMethod;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.stereotype.Component;
import org.springframework.util.AntPathMatcher;

/**
 * Authoritative route-policy catalog shared by web security configuration,
 * API-token scope checks, and request-context projection.
 */
@Component
public class RouteSecurityPolicyRegistry {

    private static final List<RouteAuthorizationPolicy> AUTHORIZATION_POLICIES = List.of(
            RouteAuthorizationPolicy.permitAll(null, "/api/v1/health"),
            RouteAuthorizationPolicy.permitAll(null, "/api/v1/auth/providers"),
            RouteAuthorizationPolicy.permitAll(null, "/api/v1/auth/methods"),
            RouteAuthorizationPolicy.permitAll(null, "/api/v1/auth/me"),
            RouteAuthorizationPolicy.permitAll(null, "/api/v1/auth/session/bootstrap"),
            RouteAuthorizationPolicy.permitAll(null, "/api/v1/auth/direct/login"),
            RouteAuthorizationPolicy.permitAll(null, "/api/v1/auth/local/**"),
            RouteAuthorizationPolicy.permitAll(null, "/api/v1/auth/captcha"),
            RouteAuthorizationPolicy.permitAll(null, "/api/v1/auth/device/**"),
            // ★ 当前登录用户的菜单树：登录即可访问（不要限定角色）。
            //   这条规则必须排在 "/api/v1/admin/**" 通配规则之前，否则会被抢先匹配。
            RouteAuthorizationPolicy.authenticated(HttpMethod.GET, "/api/v1/auth/menu"),
            RouteAuthorizationPolicy.permitAll(null, "/api/v1/check"),
            RouteAuthorizationPolicy.permitAll(null, "/actuator/health"),
            RouteAuthorizationPolicy.permitAll(null, "/v3/api-docs/**"),
            RouteAuthorizationPolicy.permitAll(null, "/swagger-ui/**"),
            RouteAuthorizationPolicy.permitAll(null, "/.well-known/**"),
            RouteAuthorizationPolicy.roles(null, "/actuator/prometheus", "SUPER_ADMIN", "AUDITOR"),
            RouteAuthorizationPolicy.authenticated(HttpMethod.GET, "/api/v1/namespaces"),
            RouteAuthorizationPolicy.authenticated(HttpMethod.GET, "/api/v1/namespaces/*"),
            RouteAuthorizationPolicy.authenticated(HttpMethod.GET, "/api/web/namespaces"),
            RouteAuthorizationPolicy.authenticated(HttpMethod.GET, "/api/web/namespaces/*"),
            RouteAuthorizationPolicy.roles(null, "/api/v1/admin/roles", "USER_ADMIN", "SUPER_ADMIN"),
            RouteAuthorizationPolicy.roles(null, "/api/v1/admin/roles/**", "USER_ADMIN", "SUPER_ADMIN"),
            RouteAuthorizationPolicy.roles(null, "/api/v1/admin/permissions", "USER_ADMIN", "SUPER_ADMIN"),
            RouteAuthorizationPolicy.roles(null, "/api/v1/admin/permissions/**", "USER_ADMIN", "SUPER_ADMIN"),
            // ★ 菜单管理：必须排在 "/api/v1/admin/**" 通配规则之前，否则只会要求登录。
            RouteAuthorizationPolicy.roles(null, "/api/v1/admin/menus", "USER_ADMIN", "SUPER_ADMIN"),
            RouteAuthorizationPolicy.roles(null, "/api/v1/admin/menus/**", "USER_ADMIN", "SUPER_ADMIN"),
            RouteAuthorizationPolicy.authenticated(null, "/api/v1/admin/**"),
            RouteAuthorizationPolicy.authenticated(null, "/api/v1/attachments"),
            RouteAuthorizationPolicy.authenticated(null, "/api/v1/attachments/**"),
            RouteAuthorizationPolicy.authenticated(HttpMethod.GET, "/api/cli/v1/auth/whoami")
    );

    private static final List<ApiTokenPolicy> API_TOKEN_POLICIES = List.of(
            ApiTokenPolicy.allow(null, "/api/v1/health"),
            ApiTokenPolicy.allow(null, "/api/v1/auth/providers"),
            ApiTokenPolicy.allow(null, "/api/v1/auth/me"),
            ApiTokenPolicy.allow(null, "/api/v1/auth/device/**"),
            ApiTokenPolicy.allow(null, "/api/v1/check"),
            ApiTokenPolicy.allow(HttpMethod.GET, "/api/v1/whoami"),
            ApiTokenPolicy.allow(HttpMethod.GET, "/api/v1/namespaces"),
            ApiTokenPolicy.allow(HttpMethod.GET, "/api/v1/namespaces/*"),
            ApiTokenPolicy.allow(HttpMethod.GET, "/api/web/namespaces"),
            ApiTokenPolicy.allow(HttpMethod.GET, "/api/web/namespaces/*"),
            ApiTokenPolicy.allow(null, "/.well-known/**"),
            ApiTokenPolicy.allow(null, "/actuator/health"),
            ApiTokenPolicy.allow(null, "/v3/api-docs/**"),
            ApiTokenPolicy.allow(null, "/swagger-ui/**"),
            ApiTokenPolicy.require(null, "/api/v1/tokens", "token:manage"),
            ApiTokenPolicy.require(null, "/api/v1/tokens/**", "token:manage"),
            ApiTokenPolicy.allow(HttpMethod.GET, "/api/cli/v1/auth/whoami")
    );

    private final AntPathMatcher pathMatcher = new AntPathMatcher();

    public List<RouteAuthorizationPolicy> authorizationPolicies() {
        return AUTHORIZATION_POLICIES;
    }

    public ApiTokenAuthorizationDecision authorizeApiToken(String method, String path, Set<String> tokenScopes) {
        if (!isApiPath(path)) {
            return ApiTokenAuthorizationDecision.allow();
        }

        for (ApiTokenPolicy policy : API_TOKEN_POLICIES) {
            if (!policy.matches(method, path, pathMatcher)) {
                continue;
            }
            if (policy.requiredScope() == null || tokenScopes.contains(policy.requiredScope())) {
                return ApiTokenAuthorizationDecision.allow();
            }
            return ApiTokenAuthorizationDecision.missingScope(policy.requiredScope());
        }

        return ApiTokenAuthorizationDecision.unsupported(path);
    }

    public boolean shouldIgnoreCsrf(String path, String authorizationHeader) {
        if (authorizationHeader != null && authorizationHeader.startsWith("Bearer ")) {
            return true;
        }
        if (path == null) {
            return false;
        }
        // ★ 仅豁免真正不需要 CSRF 的匿名入口（登录 / 注册 / 验证码 / 密码重置 / 直接登录 /
        //   会话引导 / 设备授权流）。其余 /api/**（包括 logout、改密码等状态变更接口）
        //   都必须携带 X-XSRF-TOKEN 请求头。
        for (String exempt : CSRF_EXEMPT_PATTERNS) {
            if (pathMatcher.match(exempt, path)) {
                return true;
            }
        }
        return false;
    }

    /**
     * 匿名入口白名单（无用户会话可攻击，且部分客户端首次请求时尚无 CSRF cookie）。
     */
    private static final List<String> CSRF_EXEMPT_PATTERNS = List.of(
            "/api/v1/auth/local/login",
            "/api/v1/auth/local/register",
            "/api/v1/auth/local/password-reset/request",
            "/api/v1/auth/local/password-reset/confirm",
            "/api/v1/auth/direct/login",
            "/api/v1/auth/session/bootstrap",
            "/api/v1/auth/device/**");

    /**
     * ★ 这些接口**不依赖登录上下文**，解析 session 反而有害。
     *
     *   背景：AuthContextFilter 对所有 /api/ 路径都会去读 session、解析当前用户。
     *   但「图形验证码」这类接口是给登录页用的匿名接口 —— 如果浏览器还带着一个
     *   **已失效**的 SESSION cookie（session 过期 / Redis TTL 到 / 换环境后残留），
     *   解析 session 就会失败并返回 401，
     *   结果是登录页连验证码都取不到，用户直接卡在登录页进不去。
     *
     *   这里把它们排除出上下文投影范围：匿名接口就让它匿名。
     */
    private static final Set<String> CONTEXT_FREE_PATHS = Set.of(
            "/api/v1/auth/captcha",
            "/api/v1/auth/providers",
            "/api/v1/auth/methods",
            "/api/v1/health",
            "/api/v1/check");

    public boolean shouldProjectRequestContext(String path) {
        if (path == null || !path.startsWith("/api/")) {
            return false;
        }
        return !CONTEXT_FREE_PATHS.contains(path);
    }

    private boolean isApiPath(String path) {
        return shouldProjectRequestContext(path);
    }

    public record ApiTokenAuthorizationDecision(boolean allowed, String requiredScope, String message) {
        public static ApiTokenAuthorizationDecision allow() {
            return new ApiTokenAuthorizationDecision(true, null, null);
        }

        public static ApiTokenAuthorizationDecision missingScope(String requiredScope) {
            return new ApiTokenAuthorizationDecision(false, requiredScope, "Missing API token scope: " + requiredScope);
        }

        public static ApiTokenAuthorizationDecision unsupported(String path) {
            return new ApiTokenAuthorizationDecision(false, null, "API token cannot access endpoint: " + path);
        }
    }

    public enum AccessLevel {
        PERMIT_ALL,
        AUTHENTICATED,
        ROLE_PROTECTED
    }

    public record RouteAuthorizationPolicy(HttpMethod method, String pattern, AccessLevel accessLevel, String[] roles) {
        public static RouteAuthorizationPolicy permitAll(HttpMethod method, String pattern) {
            return new RouteAuthorizationPolicy(method, pattern, AccessLevel.PERMIT_ALL, new String[0]);
        }

        public static RouteAuthorizationPolicy authenticated(HttpMethod method, String pattern) {
            return new RouteAuthorizationPolicy(method, pattern, AccessLevel.AUTHENTICATED, new String[0]);
        }

        public static RouteAuthorizationPolicy roles(HttpMethod method, String pattern, String... roles) {
            return new RouteAuthorizationPolicy(method, pattern, AccessLevel.ROLE_PROTECTED, roles);
        }

        public RequestMatcher toRequestMatcher() {
            return method == null
                    ? PathPatternRequestMatcher.pathPattern(pattern)
                    : PathPatternRequestMatcher.pathPattern(method, pattern);
        }
    }

    private record ApiTokenPolicy(HttpMethod method, String pattern, String requiredScope) {
        static ApiTokenPolicy allow(HttpMethod method, String pattern) {
            return new ApiTokenPolicy(method, pattern, null);
        }

        static ApiTokenPolicy require(HttpMethod method, String pattern, String requiredScope) {
            return new ApiTokenPolicy(method, pattern, requiredScope);
        }

        boolean matches(String requestMethod, String requestPath, AntPathMatcher matcher) {
            if (method != null && (requestMethod == null || !method.name().equalsIgnoreCase(requestMethod))) {
                return false;
            }
            return matcher.match(pattern, requestPath);
        }
    }
}
