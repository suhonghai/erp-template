package com.iflytek.skillhub.dto;

import jakarta.validation.constraints.NotNull;

import java.util.List;

/**
 * Payload for replacing the menus granted to a role.
 *
 * <p>The semantics are full replacement: the stored bindings are cleared and
 * replaced by the submitted identifiers.
 */
public record RoleMenuIdsRequest(
        @NotNull(message = "{validation.sys.roleMenuIds.notNull}")
        List<Long> menuIds
) {
}
