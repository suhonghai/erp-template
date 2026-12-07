package com.suesea.erp.dto;

import jakarta.validation.constraints.NotBlank;

public record SysConfigRequest(
        @NotBlank(message = "{validation.sys.configKey.notBlank}")
        String configKey,
        String configValue,
        String configName,
        String remark
) {
}
