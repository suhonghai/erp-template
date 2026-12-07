package com.suesea.erp.dto;

import com.suesea.erp.domain.namespace.NamespaceMember;
import com.suesea.erp.domain.namespace.NamespaceRole;
import com.suesea.erp.domain.user.UserAccount;

import java.time.Instant;

public record MemberResponse(
        Long id,
        Long namespaceId,
        String userId,
        String displayName,
        String email,
        NamespaceRole role,
        Instant createdAt,
        Instant updatedAt
) {
    public static MemberResponse from(NamespaceMember member) {
        return new MemberResponse(
                member.getId(),
                member.getNamespaceId(),
                member.getUserId(),
                null,
                null,
                member.getRole(),
                member.getCreatedAt(),
                member.getUpdatedAt()
        );
    }

    public static MemberResponse from(NamespaceMember member, UserAccount user) {
        return new MemberResponse(
                member.getId(),
                member.getNamespaceId(),
                member.getUserId(),
                user != null ? user.getDisplayName() : null,
                user != null ? user.getEmail() : null,
                member.getRole(),
                member.getCreatedAt(),
                member.getUpdatedAt()
        );
    }
}
