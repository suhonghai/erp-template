package com.suesea.erp.dto;

public record MergeInitiateResponse(
    Long mergeRequestId,
    String secondaryUserId,
    String verificationToken,
    String expiresAt
) {}
