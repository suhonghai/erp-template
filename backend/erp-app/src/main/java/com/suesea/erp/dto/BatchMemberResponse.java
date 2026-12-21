package com.suesea.erp.dto;

import java.util.List;

public record BatchMemberResponse(
        int totalCount,
        int successCount,
        int failureCount,
        List<BatchMemberResult> results
) {}
