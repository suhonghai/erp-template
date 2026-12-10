package com.suesea.erp.search;

import java.util.List;

/**
 * Compact search response containing matching item identifiers and pagination metadata.
 */
public record SearchResult(
        List<Long> itemIds,
        long total,
        int page,
        int size
) {}
