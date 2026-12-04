package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import com.iflytek.skillhub.domain.system.SysStatus;
import org.springframework.util.StringUtils;

/**
 * Shared validation helpers for the ERP master data services.
 */
public final class MasterDataValues {

    private MasterDataValues() {
    }

    /**
     * Resolves the status flag, keeping the previous value when the request omits it.
     *
     * @throws DomainBadRequestException when the requested status is neither '1' nor '0'
     */
    public static String resolveStatus(String requested, String fallback) {
        if (!StringUtils.hasText(requested)) {
            return fallback;
        }
        String value = requested.trim();
        if (!SysStatus.ENABLED.equals(value) && !SysStatus.DISABLED.equals(value)) {
            throw new DomainBadRequestException("masterdata.error.invalidStatus", requested);
        }
        return value;
    }

    /**
     * Trims a nullable text value into an empty string.
     */
    public static String normalize(String value) {
        return value == null ? "" : value.trim();
    }

    /**
     * Clamps the requested page size into a sane range.
     */
    public static int clampSize(int size) {
        if (size <= 0) {
            return 20;
        }
        return Math.min(size, 200);
    }

    /**
     * Clamps the requested page index to a non-negative value.
     */
    public static int clampPage(int page) {
        return Math.max(page, 0);
    }
}
