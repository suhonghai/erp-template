package com.iflytek.skillhub.domain.approval;

/**
 * Lifecycle state of an approval instance.
 *
 * <p>The platform stores these as plain strings so that reporting tools can
 * filter on them without depending on Java enum names.
 */
public enum ApprovalStatus {

    /** Submitted and waiting for the next approval node. */
    PENDING,

    /** Every approval node passed; terminal state. */
    APPROVED,

    /** Rejected by an approver; terminal state. */
    REJECTED,

    /** Withdrawn by the submitter before completion; terminal state. */
    CANCELLED;

    /**
     * Parses a stored status value, tolerating surrounding whitespace and
     * mixed case. Returns {@code null} for blank input.
     */
    public static ApprovalStatus parse(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        for (ApprovalStatus status : values()) {
            if (status.name().equalsIgnoreCase(value.trim())) {
                return status;
            }
        }
        return null;
    }

    /**
     * Returns {@code true} when the instance can no longer move forward.
     */
    public boolean isTerminal() {
        return this != PENDING;
    }
}
