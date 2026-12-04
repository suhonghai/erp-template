package com.iflytek.skillhub.dto;

import jakarta.validation.constraints.NotBlank;

public record SysDictItemRequest(
        @NotBlank(message = "{validation.sys.dictType.notBlank}")
        String dictType,
        @NotBlank(message = "{validation.sys.dictLabel.notBlank}")
        String dictLabel,
        @NotBlank(message = "{validation.sys.dictValue.notBlank}")
        String dictValue,
        Integer sortOrder,
        String remark,
        String status
) {
}
