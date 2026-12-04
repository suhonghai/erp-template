package com.iflytek.skillhub.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;

import java.util.List;

/**
 * Payload used to create or replace an approval template together with its
 * whole node chain.
 */
public record ApprovalTemplateRequest(
        @NotBlank(message = "{validation.approval.code.notBlank}")
        String code,
        @NotBlank(message = "{validation.approval.name.notBlank}")
        String name,
        @NotBlank(message = "{validation.approval.docType.notBlank}")
        String docType,
        String status,
        String remark,
        @Valid
        List<ApprovalNodeRequest> nodes
) {
}
