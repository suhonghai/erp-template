package com.iflytek.skillhub.dto;

import jakarta.validation.constraints.NotBlank;

public record SysPostRequest(
        @NotBlank(message = "{validation.sys.postCode.notBlank}")
        String postCode,
        @NotBlank(message = "{validation.sys.postName.notBlank}")
        String postName,
        Integer orderNum,
        String status,
        String remark
) {
}
