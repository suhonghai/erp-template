package com.iflytek.skillhub.dto;

public record SysPostResponse(
        Long id,
        String postCode,
        String postName,
        Integer orderNum,
        String status,
        String remark
) {
}
