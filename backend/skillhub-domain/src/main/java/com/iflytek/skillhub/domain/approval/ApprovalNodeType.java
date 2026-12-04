package com.iflytek.skillhub.domain.approval;

/**
 * Kind of a node inside an approval template.
 *
 * <p>{@link #APPROVAL} nodes form the serial chain a document walks through,
 * {@link #COPY} nodes only receive a copy of the document and never block it.
 */
public enum ApprovalNodeType {

    /** An approval step; the document waits until a matching role acts. */
    APPROVAL,

    /** A carbon-copy step; skipped by the flow engine. */
    COPY;

    /**
     * Parses a stored node type, falling back to {@link #APPROVAL} for blank
     * or unknown input so that legacy rows keep working.
     */
    public static ApprovalNodeType parse(String value) {
        if (value == null || value.isBlank()) {
            return APPROVAL;
        }
        for (ApprovalNodeType type : values()) {
            if (type.name().equalsIgnoreCase(value.trim())) {
                return type;
            }
        }
        return APPROVAL;
    }

    /**
     * Returns {@code true} when the node participates in the serial chain.
     */
    public boolean isApproval() {
        return this == APPROVAL;
    }
}
