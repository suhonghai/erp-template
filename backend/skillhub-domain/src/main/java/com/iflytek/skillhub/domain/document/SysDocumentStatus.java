package com.iflytek.skillhub.domain.document;

import java.util.Set;

/**
 * Lifecycle states shared by every business document.
 *
 * <p>The state machine is intentionally kept in the domain layer so that the
 * transition rules cannot be bypassed by a controller writing the {@code
 * status} column directly.
 *
 * <pre>
 * DRAFT -&gt; SUBMITTED -&gt; APPROVING -&gt; APPROVED -&gt; EFFECTIVE -&gt; VOIDED
 * </pre>
 */
public enum SysDocumentStatus {

    /** Editable draft, the only status that allows line-item changes. */
    DRAFT,

    /** Submitted for review, waiting for an approver to pick it up. */
    SUBMITTED,

    /** Under review by an approver; may still be rejected back to draft. */
    APPROVING,

    /** Approved but not yet effective. */
    APPROVED,

    /** Effective: the document already produced its business effect. */
    EFFECTIVE,

    /** Voided, terminal state. */
    VOIDED;

    /**
     * Tells whether documents in this status may still be edited or deleted.
     */
    public boolean isEditable() {
        return this == DRAFT;
    }

    /**
     * Tells whether a document may move from this status to the given target.
     */
    public boolean canTransitionTo(SysDocumentStatus target) {
        return target != null && allowedTargets().contains(target);
    }

    /**
     * Returns the set of statuses reachable from this one.
     */
    public Set<SysDocumentStatus> allowedTargets() {
        return switch (this) {
            case DRAFT -> Set.of(SUBMITTED);
            case SUBMITTED -> Set.of(APPROVING, APPROVED, DRAFT);
            case APPROVING -> Set.of(APPROVED, DRAFT);
            case APPROVED -> Set.of(EFFECTIVE, VOIDED);
            case EFFECTIVE -> Set.of(VOIDED);
            case VOIDED -> Set.of();
        };
    }

    /**
     * Resolves a status from its persisted name, returning {@code null} when
     * the value is unknown.
     */
    public static SysDocumentStatus fromName(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        for (SysDocumentStatus status : values()) {
            if (status.name().equalsIgnoreCase(value.trim())) {
                return status;
            }
        }
        return null;
    }
}
