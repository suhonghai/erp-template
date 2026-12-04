package com.iflytek.skillhub.dto;

public record SysDictItemResponse(
        Long id,
        String dictType,
        String dictLabel,
        String dictValue,
        Integer sortOrder,
        String status,
        String remark
) {
}
