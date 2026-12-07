package com.suesea.erp.dto;

import com.suesea.erp.domain.namespace.NamespaceRole;
import jakarta.validation.constraints.NotNull;

public record MemberRequest(
        @NotNull(message = "{validation.member.userId.notNull}")
        String userId,

        @NotNull(message = "{validation.member.role.notNull}")
        NamespaceRole role
) {}
