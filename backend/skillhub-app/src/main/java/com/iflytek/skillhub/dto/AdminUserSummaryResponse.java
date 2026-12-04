package com.iflytek.skillhub.dto;

import java.time.Instant;
import java.util.List;

public record AdminUserSummaryResponse(
        String userId,
        String displayName,
        String email,
        String avatarUrl,
        List<String> platformRoles,
        String status,
        Instant createdAt
) {
}
