package com.iflytek.skillhub.domain.document;

/**
 * Business actions recorded in the document ledger.
 *
 * <p>Every ledger entry maps one action to the status transition it caused, so
 * reports can be rebuilt from the ledger alone without replaying the header.
 */
public enum SysDocumentAction {

    /** Document created. */
    CREATE,

    /** Draft submitted for review. */
    SUBMIT,

    /** Draft amended (edited) before submission. */
    AMEND,

    /** Submitted document picked up for review. */
    START_REVIEW,

    /** Document approved. */
    APPROVE,

    /** Review rejected, the document goes back to draft. */
    REJECT,

    /** Approved document became effective. */
    EFFECTIVE,

    /** Document voided. */
    VOID
}
