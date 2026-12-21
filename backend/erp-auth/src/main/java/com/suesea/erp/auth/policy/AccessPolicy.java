package com.suesea.erp.auth.policy;

import com.suesea.erp.auth.oauth.OAuthClaims;

/**
 * Policy contract for deciding whether externally authenticated users may enter the platform.
 */
public interface AccessPolicy {
    AccessDecision evaluate(OAuthClaims claims);
}
