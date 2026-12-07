package com.suesea.erp.dto;

public record SysDeptResponse(
        Long id,
        String parentId,
        String deptCode,
        String deptName,
        Integer orderNum,
        String status
) {
}
