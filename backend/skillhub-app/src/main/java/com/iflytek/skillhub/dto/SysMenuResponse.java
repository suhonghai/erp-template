package com.iflytek.skillhub.dto;

/**
 * Flat menu representation returned by the admin menu API.
 */
public record SysMenuResponse(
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
        String status
) {
}
