package com.suesea.erp.dto;

import jakarta.validation.constraints.NotBlank;

public record MergeInitiateRequest(
    @NotBlank(message = "{validation.merge.accountIdentifier.notBlank}")
    String secondaryIdentifier
) {}
