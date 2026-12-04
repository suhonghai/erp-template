package com.iflytek.skillhub.domain.approval;

/**
 * Actions recorded on an approval instance.
 *
 * <p>Every state transition of an instance produces exactly one record, so
 * the record table doubles as the audit trail of the whole flow.
 */
public enum ApprovalAction {

    /** The submitter handed the document over to the first approval node. */
    SUBMIT,

    /** An approver passed the current node. */
    APPROVE,

    /** An approver rejected the document; terminal state. */
    REJECT,

    /** The submitter withdrew the document; terminal state. */
    CANCEL;

    /**
     * Parses a stored action value, returning {@code null} for unknown input.
     */
    public static ApprovalAction parse(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        for (ApprovalAction action : values()) {
            if (action.name().equalsIgnoreCase(value.trim())) {
                return action;
            }
        }
        return null;
    }
}
