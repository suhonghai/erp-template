package com.iflytek.skillhub.dto;

import jakarta.validation.constraints.NotBlank;

public record SysDictTypeRequest(
        @NotBlank(message = "{validation.sys.dictType.notBlank}")
        String dictType,
        @NotBlank(message = "{validation.sys.dictName.notBlank}")
        String dictName,
        String remark,
        String status
) {
}
