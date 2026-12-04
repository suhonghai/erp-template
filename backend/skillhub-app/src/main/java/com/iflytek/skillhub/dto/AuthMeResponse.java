package com.iflytek.skillhub.dto;

import com.iflytek.skillhub.auth.rbac.PlatformPrincipal;

import java.util.List;
import java.util.Set;

/**
 * Current-user payload returned by login / register / {@code GET /auth/me}.
 *
 * <p>{@code permissions} carries the effective permission codes resolved from
 * RBAC (role → permission). The web client uses them both for page-level route
 * filtering and for button-level {@code v-permissions} checks, so changing a
 * role's permissions takes effect on the next {@code /auth/me} call without a
 * frontend redeploy.
 */
public record AuthMeResponse(
        String userId,
        String displayName,
        String email,
        String avatarUrl,
        String oauthProvider,
        Set<String> platformRoles,
        List<String> permissions
) {
    /** Response for flows that do not resolve RBAC permissions (OAuth bootstrap, direct login). */
    public static AuthMeResponse from(PlatformPrincipal principal) {
        return from(principal, Set.of());
    }

    public static AuthMeResponse from(PlatformPrincipal principal, Set<String> permissionCodes) {
        return new AuthMeResponse(
                principal.userId(),
                principal.displayName(),
                principal.email() != null ? principal.email() : "",
                principal.avatarUrl() != null ? principal.avatarUrl() : "",
                principal.oauthProvider(),
                principal.platformRoles(),
                permissionCodes == null ? List.of() : permissionCodes.stream().sorted().toList()
        );
    }
}
