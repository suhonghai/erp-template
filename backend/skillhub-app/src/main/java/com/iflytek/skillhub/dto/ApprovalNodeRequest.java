package com.iflytek.skillhub.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * One approval step of an approval template.
 */
public record ApprovalNodeRequest(
        @NotBlank(message = "{validation.approval.nodeName.notBlank}")
        String nodeName,
        Integer nodeOrder,
        @NotBlank(message = "{validation.approval.approverRole.notBlank}")
        String approverRole,
        String nodeType
) {
}
