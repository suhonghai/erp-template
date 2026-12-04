package com.iflytek.skillhub.dto;

import java.time.Instant;

public record SysNoticeResponse(
        Long id,
        String title,
        String noticeType,
        String content,
        String status,
        Instant publishedAt,
        Instant createdAt
) {
}
