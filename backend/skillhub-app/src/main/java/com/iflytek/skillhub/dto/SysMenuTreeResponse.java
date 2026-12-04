package com.iflytek.skillhub.dto;

import java.util.List;

/**
 * Menu node of the menu tree returned by both the admin tree endpoint and the
 * current-user menu endpoint.
 */
public record SysMenuTreeResponse(
        Long id,
        Long parentId,
        String menuName,
        String menuType,
        String path,
        String component,
        String icon,
        String permissionCode,
        Integer orderNum,
        Boolean visible,
        String status,
        List<SysMenuTreeResponse> children
) {
}
