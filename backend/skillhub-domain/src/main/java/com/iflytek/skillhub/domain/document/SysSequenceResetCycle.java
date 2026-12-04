package com.iflytek.skillhub.domain.document;

/**
 * Controls when the numeric part of a document number is reset to zero.
 */
public enum SysSequenceResetCycle {

    /** Counter restarts every day. */
    DAY,

    /** Counter restarts every month. */
    MONTH,

    /** Counter restarts every year. */
    YEAR,

    /** Counter never restarts. */
    NEVER;

    /**
     * Resolves a reset cycle from its persisted name, returning {@code null}
     * when the value is unknown.
     */
    public static SysSequenceResetCycle fromName(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        for (SysSequenceResetCycle cycle : values()) {
            if (cycle.name().equalsIgnoreCase(value.trim())) {
                return cycle;
            }
        }
        return null;
    }
}
