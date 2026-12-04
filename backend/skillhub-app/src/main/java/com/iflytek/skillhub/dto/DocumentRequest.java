package com.iflytek.skillhub.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;
import java.util.List;

/**
 * Payload used to create or amend a generic document.
 */
public record DocumentRequest(
        @NotBlank(message = "{validation.document.docType.notBlank}")
        String docType,
        @NotNull(message = "{validation.document.docDate.notNull}")
        LocalDate docDate,
        Long partnerId,
        String partnerName,
        @NotEmpty(message = "{validation.document.items.notEmpty}")
        @Valid
        List<DocumentItemRequest> items,
        String remark
) {
}
