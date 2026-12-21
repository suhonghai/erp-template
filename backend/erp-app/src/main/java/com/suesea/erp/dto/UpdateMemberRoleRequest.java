package com.suesea.erp.dto;

import com.suesea.erp.domain.namespace.NamespaceRole;
import jakarta.validation.constraints.NotNull;

public record UpdateMemberRoleRequest(
        @NotNull(message = "{validation.member.role.notNull}")
        NamespaceRole role
) {}
