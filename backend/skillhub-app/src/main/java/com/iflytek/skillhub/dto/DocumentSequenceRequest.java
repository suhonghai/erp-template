package com.iflytek.skillhub.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;

/**
 * Payload used to create or amend a document numbering rule.
 */
public record DocumentSequenceRequest(
        @NotBlank(message = "{validation.document.docType.notBlank}")
        String docType,
        @NotBlank(message = "{validation.document.prefix.notBlank}")
        String prefix,
        String dateFormat,
        @Min(value = 1, message = "{validation.document.seqLength.invalid}")
        @Max(value = 12, message = "{validation.document.seqLength.invalid}")
        Integer seqLength,
        String resetCycle
) {
}
