package com.iflytek.skillhub.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Payload for creating or updating an ERP menu.
 *
 * <p>The field names are part of the admin console contract and must stay
 * stable: the frontend sends them verbatim.
 */
public record SysMenuRequest(
        Long parentId,
        @NotBlank(message = "{validation.sys.menuName.notBlank}")
        String menuName,
        @NotBlank(message = "{validation.sys.menuType.notBlank}")
        String menuType,
        String path,
        String component,
        String icon,
        Integer orderNum,
        String permissionCode,
        Boolean visible,
        String status
) {
}
