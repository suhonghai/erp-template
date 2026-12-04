package com.iflytek.skillhub.dto;

import java.util.List;

public record SysDeptTreeResponse(
        Long id,
        String parentId,
        String deptCode,
        String deptName,
        Integer orderNum,
        String status,
        List<SysDeptTreeResponse> children
) {
}
