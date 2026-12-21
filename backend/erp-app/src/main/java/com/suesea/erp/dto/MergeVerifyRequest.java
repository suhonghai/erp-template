package com.suesea.erp.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record MergeVerifyRequest(
    @NotNull(message = "{validation.merge.requestId.notNull}")
    Long mergeRequestId,
    @NotBlank(message = "{validation.merge.token.notBlank}")
    String verificationToken
) {}
