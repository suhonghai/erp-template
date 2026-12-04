package com.iflytek.skillhub.domain.approval;

/**
 * Extension point used to notify the document module about approval outcomes.
 *
 * <p>★ The approval engine never imports the document engine directly: the two
 * modules are developed independently and a hard dependency would create a
 * cycle. Instead the document module publishes a bean implementing this
 * interface and the approval engine looks it up lazily.
 *
 * <p>Registering an implementation is entirely optional — when no bean
 * implements this interface the approval flow keeps working and simply skips
 * the notification.
 *
 * <p>Typical implementation in the document module:
 * <pre>{@code
 * @Component
 * public class DocumentApprovalCallbackImpl implements DocumentApprovalCallback {
 *     @Override
 *     public void onApproved(String docType, Long docId, String docNo) {
 *         // mark the document as approved
 *     }
 *
 *     @Override
 *     public void onRejected(String docType, Long docId, String docNo, String reason) {
 *         // roll the document back to draft
 *     }
 * }
 * }</pre>
 */
public interface DocumentApprovalCallback {

    /**
     * Invoked when the last approval node of an instance passed.
     *
     * @param docType document type code, e.g. {@code PURCHASE_ORDER}
     * @param docId   identifier of the approved document
     * @param docNo   business number of the approved document, may be {@code null}
     */
    void onApproved(String docType, Long docId, String docNo);

    /**
     * Invoked when an approver rejected an instance.
     *
     * <p>Rejection is a terminal state; the document module is expected to roll
     * the document back to an editable state.
     *
     * @param docType document type code
     * @param docId   identifier of the rejected document
     * @param docNo   business number of the rejected document, may be {@code null}
     * @param reason  rejection comment, may be {@code null}
     */
    void onRejected(String docType, Long docId, String docNo, String reason);
}
