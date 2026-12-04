package com.iflytek.skillhub.dto;

import jakarta.validation.constraints.NotBlank;

public record SysDeptRequest(
        String parentId,
        @NotBlank(message = "{validation.sys.deptCode.notBlank}")
        String deptCode,
        @NotBlank(message = "{validation.sys.deptName.notBlank}")
        String deptName,
        Integer orderNum,
        String status
) {
}
