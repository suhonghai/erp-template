package com.suesea.erp.dto;

import jakarta.validation.constraints.NotBlank;

public record SysNoticeRequest(
        @NotBlank(message = "{validation.sys.notice.title.notBlank}")
        String title,
        String noticeType,
        String content,
        String status
) {
}
