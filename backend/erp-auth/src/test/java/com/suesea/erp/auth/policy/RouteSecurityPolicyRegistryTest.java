package com.suesea.erp.auth.policy;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.springframework.http.HttpMethod;
import java.util.Set;
import org.junit.jupiter.api.Test;

class RouteSecurityPolicyRegistryTest {

    private final RouteSecurityPolicyRegistry registry = new RouteSecurityPolicyRegistry();

    @Test
    void authorizeApiToken_requiresManageScopeForTokenEndpoints() {
        var denied = registry.authorizeApiToken("POST", "/api/v1/tokens", Set.of("token:read"));
        var allowed = registry.authorizeApiToken("POST", "/api/v1/tokens", Set.of("token:manage"));

        assertFalse(denied.allowed());
        assertEquals("token:manage", denied.requiredScope());
        assertTrue(allowed.allowed());
    }

    @Test
    void authorizeApiToken_requiresDeleteScopeForHardDeleteEndpoint() {
        var denied = registry.authorizeApiToken("DELETE", "/api/v1/tokens/42", Set.of("token:read"));
        var allowed = registry.authorizeApiToken("DELETE", "/api/v1/tokens/42", Set.of("token:manage"));

        assertFalse(denied.allowed());
        assertEquals("token:manage", denied.requiredScope());
        assertTrue(allowed.allowed());
    }

    @Test
    void authorizationPolicies_shouldDeclareRoleProtectedRuleForAdminRoles() {
        boolean matched = registry.authorizationPolicies().stream()
                .anyMatch(policy -> policy.method() == null
                        && "/api/v1/admin/roles/**".equals(policy.pattern())
                        && policy.accessLevel() == RouteSecurityPolicyRegistry.AccessLevel.ROLE_PROTECTED
                        && Set.of(policy.roles()).contains("SUPER_ADMIN"));

        assertTrue(matched);
    }

    @Test
    void authorizationPolicies_shouldKeepPublicEndpointsAnonymous() {
        boolean matchedHealth = registry.authorizationPolicies().stream()
                .anyMatch(policy -> policy.method() == null
                        && "/api/v1/health".equals(policy.pattern())
                        && policy.accessLevel() == RouteSecurityPolicyRegistry.AccessLevel.PERMIT_ALL);
        boolean matchedProviders = registry.authorizationPolicies().stream()
                .anyMatch(policy -> policy.method() == null
                        && "/api/v1/auth/providers".equals(policy.pattern())
                        && policy.accessLevel() == RouteSecurityPolicyRegistry.AccessLevel.PERMIT_ALL);

        assertTrue(matchedHealth);
        assertTrue(matchedProviders);
    }

    @Test
    void authorizationPolicies_shouldRequireAuthenticationForNamespaceDiscovery() {
        boolean matchedV1 = registry.authorizationPolicies().stream()
                .anyMatch(policy -> policy.method() == HttpMethod.GET
                        && "/api/v1/namespaces".equals(policy.pattern())
                        && policy.accessLevel() == RouteSecurityPolicyRegistry.AccessLevel.AUTHENTICATED);
        boolean matchedWeb = registry.authorizationPolicies().stream()
                .anyMatch(policy -> policy.method() == HttpMethod.GET
                        && "/api/web/namespaces".equals(policy.pattern())
                        && policy.accessLevel() == RouteSecurityPolicyRegistry.AccessLevel.AUTHENTICATED);

        assertTrue(matchedV1);
        assertTrue(matchedWeb);
    }

    @Test
    void authorizationPolicies_shouldNotDeclareNamespaceBundleDownloadRoutes() {
        String v1Route = "/api/v1/namespaces/*/reports/" + "download";
        String webRoute = "/api/web/namespaces/*/reports/" + "download";
        boolean matchedV1 = registry.authorizationPolicies().stream()
                .anyMatch(policy -> policy.method() == HttpMethod.GET
                        && v1Route.equals(policy.pattern()));
        boolean matchedWeb = registry.authorizationPolicies().stream()
                .anyMatch(policy -> policy.method() == HttpMethod.GET
                        && webRoute.equals(policy.pattern()));

        assertFalse(matchedV1);
        assertFalse(matchedWeb);
        assertFalse(registry.authorizeApiToken("GET", "/api/v1/namespaces/global/reports/" + "download", Set.of()).allowed());
        assertFalse(registry.authorizeApiToken("GET", "/api/web/namespaces/global/reports/" + "download", Set.of()).allowed());
    }

    @Test
    void apiTokenPolicySupportsNativeCliRoutes() {
        assertTrue(registry.authorizeApiToken("GET", "/api/cli/v1/auth/whoami", Set.of()).allowed());
        // ★ 业务模块已删除，CLI 侧对应的端点也随之不存在 ——
        //   API Token 不应该还能访问这些路径（unsupported → 不放行）。
        assertFalse(registry.authorizeApiToken("GET", "/api/cli/v1/items/search", Set.of()).allowed());
        assertFalse(registry.authorizeApiToken("POST", "/api/cli/v1/items/global/publish", Set.of("write")).allowed());
        assertFalse(registry.authorizeApiToken("DELETE", "/api/cli/v1/items/global/demo", Set.of("unknown:scope")).allowed());
    }

    @Test
    void routeAuthorizationProtectsNativeCliRoutesByAuthentication() {
        boolean matched = registry.authorizationPolicies().stream()
                .anyMatch(policy -> policy.method() == HttpMethod.GET
                        && "/api/cli/v1/auth/whoami".equals(policy.pattern())
                        && policy.accessLevel() == RouteSecurityPolicyRegistry.AccessLevel.AUTHENTICATED);

        assertTrue(matched);
    }

    /**
     * ★ CSRF 豁免的新契约：只有真正不需要 CSRF 的匿名入口才豁免，
     *   其余 /api/**（含受保护的写接口）都必须携带 X-XSRF-TOKEN。
     *   断言用的路径取自 RouteSecurityPolicyRegistry.CSRF_EXEMPT_PATTERNS。
     */
    @Test
    void shouldIgnoreCsrf_exemptsOnlyAnonymousEntryPointsAndBearerRequests() {
        // 白名单内的匿名入口 → 豁免
        assertTrue(registry.shouldIgnoreCsrf("/api/v1/auth/local/login", null));
        assertTrue(registry.shouldIgnoreCsrf("/api/v1/auth/local/register", null));
        assertTrue(registry.shouldIgnoreCsrf("/api/v1/auth/local/password-reset/request", null));
        assertTrue(registry.shouldIgnoreCsrf("/api/v1/auth/local/password-reset/confirm", null));
        assertTrue(registry.shouldIgnoreCsrf("/api/v1/auth/direct/login", null));
        assertTrue(registry.shouldIgnoreCsrf("/api/v1/auth/session/bootstrap", null));
        assertTrue(registry.shouldIgnoreCsrf("/api/v1/auth/device/code", null));

        // 普通受保护接口不再被豁免 → 必须带 CSRF 头
        assertFalse(registry.shouldIgnoreCsrf("/api/v1/admin/users", null));
        assertFalse(registry.shouldIgnoreCsrf("/api/v1/auth/local/change-password", null));

        // Bearer 认证的请求与路径无关，一律豁免
        assertTrue(registry.shouldIgnoreCsrf("/api/v1/admin/users", "Bearer token"));
        assertTrue(registry.shouldIgnoreCsrf("/not-api", "Bearer token"));

        // 非 API 路径 / 空路径 → 不豁免
        assertFalse(registry.shouldIgnoreCsrf("/ui/settings", null));
        assertFalse(registry.shouldIgnoreCsrf(null, null));
    }

    @Test
    void shouldProjectRequestContext_onlyForApiRoutes() {
        assertTrue(registry.shouldProjectRequestContext("/api/web/namespaces/team-a"));
        assertFalse(registry.shouldProjectRequestContext("/assets/index.css"));
    }
}
