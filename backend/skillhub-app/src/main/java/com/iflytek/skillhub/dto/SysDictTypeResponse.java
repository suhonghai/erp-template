package com.iflytek.skillhub.dto;

import java.time.Instant;

public record SysDictTypeResponse(
        Long id,
        String dictType,
        String dictName,
        String remark,
        String status,
        Instant createdAt
) {
}
