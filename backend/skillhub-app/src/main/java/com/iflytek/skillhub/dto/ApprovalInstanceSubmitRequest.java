package com.iflytek.skillhub.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * Payload used to submit a document into an approval flow.
 */
public record ApprovalInstanceSubmitRequest(
        @NotNull(message = "{validation.approval.templateId.notNull}")
        Long templateId,
        @NotBlank(message = "{validation.approval.docType.notBlank}")
        String docType,
        @NotNull(message = "{validation.approval.docId.notNull}")
        Long docId,
        String docNo,
        String title
) {
}
