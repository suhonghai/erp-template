/**
 * Generic approval flow engine.
 *
 * <p>The package owns the four building blocks of the engine:
 * <ul>
 *   <li>{@link com.suesea.erp.domain.approval.SysApprovalTemplate} — flow definition</li>
 *   <li>{@link com.suesea.erp.domain.approval.SysApprovalNode} — ordered step of a flow</li>
 *   <li>{@link com.suesea.erp.domain.approval.SysApprovalInstance} — one run of a flow</li>
 *   <li>{@link com.suesea.erp.domain.approval.SysApprovalRecord} — immutable audit trail</li>
 * </ul>
 *
 * <p>The engine talks to the document module through the
 * {@link com.suesea.erp.domain.approval.DocumentApprovalCallback} port so
 * that neither module depends on the other.
 */
package com.suesea.erp.domain.approval;
