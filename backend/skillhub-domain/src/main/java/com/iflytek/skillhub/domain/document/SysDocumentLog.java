package com.iflytek.skillhub.domain.document;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * Immutable ledger entry describing one business action performed on a
 * document.
 *
 * <p>Reports read the ledger instead of the header so that the full business
 * history (including rejected and voided documents) survives even when the
 * header is amended.
 */
@Entity
@Table(name = "sys_document_log")
public class SysDocumentLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "document_id", nullable = false)
    private Long documentId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private SysDocumentAction action;

    @Enumerated(EnumType.STRING)
    @Column(name = "from_status", length = 32)
    private SysDocumentStatus fromStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "to_status", length = 32)
    private SysDocumentStatus toStatus;

    @Column(name = "operator_id", length = 64)
    private String operatorId;

    @Column(name = "operator_name", length = 64)
    private String operatorName;

    @Column(length = 512)
    private String remark;

    @Column(name = "operated_at", nullable = false)
    private Instant operatedAt;

    protected SysDocumentLog() {
    }

    public SysDocumentLog(Long documentId,
                          SysDocumentAction action,
                          SysDocumentStatus fromStatus,
                          SysDocumentStatus toStatus,
                          String operatorId,
                          String operatorName,
                          String remark,
                          Instant operatedAt) {
        this.documentId = documentId;
        this.action = action;
        this.fromStatus = fromStatus;
        this.toStatus = toStatus;
        this.operatorId = operatorId;
        this.operatorName = operatorName;
        this.remark = remark;
        this.operatedAt = operatedAt;
    }

    public Long getId() {
        return id;
    }

    public Long getDocumentId() {
        return documentId;
    }

    public void setDocumentId(Long documentId) {
        this.documentId = documentId;
    }

    public SysDocumentAction getAction() {
        return action;
    }

    public void setAction(SysDocumentAction action) {
        this.action = action;
    }

    public SysDocumentStatus getFromStatus() {
        return fromStatus;
    }

    public void setFromStatus(SysDocumentStatus fromStatus) {
        this.fromStatus = fromStatus;
    }

    public SysDocumentStatus getToStatus() {
        return toStatus;
    }

    public void setToStatus(SysDocumentStatus toStatus) {
        this.toStatus = toStatus;
    }

    public String getOperatorId() {
        return operatorId;
    }

    public void setOperatorId(String operatorId) {
        this.operatorId = operatorId;
    }

    public String getOperatorName() {
        return operatorName;
    }

    public void setOperatorName(String operatorName) {
        this.operatorName = operatorName;
    }

    public String getRemark() {
        return remark;
    }

    public void setRemark(String remark) {
        this.remark = remark;
    }

    public Instant getOperatedAt() {
        return operatedAt;
    }

    public void setOperatedAt(Instant operatedAt) {
        this.operatedAt = operatedAt;
    }
}
