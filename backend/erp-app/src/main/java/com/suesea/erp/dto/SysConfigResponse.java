package com.suesea.erp.dto;

public record SysConfigResponse(
        Long id,
        String configKey,
        String configValue,
        String configName,
        String remark
) {
}
