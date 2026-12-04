package com.iflytek.skillhub.domain.approval;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;

import java.time.Clock;
import java.time.Instant;

/**
 * One approval run of one document.
 *
 * <p>Submitting a document creates a single instance; the instance walks
 * through the approval nodes of its template and ends in one of the terminal
 * states {@link ApprovalStatus#APPROVED}, {@link ApprovalStatus#REJECTED} or
 * {@link ApprovalStatus#CANCELLED}.
 */
@Entity
@Table(name = "sys_approval_instance")
public class SysApprovalInstance {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "template_id", nullable = false)
    private Long templateId;

    @Column(name = "doc_type", nullable = false, length = 64)
    private String docType;

    @Column(name = "doc_id", nullable = false)
    private Long docId;

    @Column(name = "doc_no", length = 64)
    private String docNo;

    @Column(length = 128)
    private String title;

    @Column(name = "current_node_id")
    private Long currentNodeId;

    @Column(nullable = false, length = 32)
    private String status = ApprovalStatus.PENDING.name();

    @Column(name = "submitted_by", length = 64)
    private String submittedBy;

    @Column(name = "submitted_at", nullable = false)
    private Instant submittedAt;

    @Column(name = "finished_at")
    private Instant finishedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected SysApprovalInstance() {
    }

    public SysApprovalInstance(Long templateId,
                                String docType,
                                Long docId,
                                String docNo,
                                String title,
                                Long currentNodeId,
                                String submittedBy,
                                Instant submittedAt) {
        this.templateId = templateId;
        this.docType = docType;
        this.docId = docId;
        this.docNo = docNo;
        this.title = title;
        this.currentNodeId = currentNodeId;
        this.status = ApprovalStatus.PENDING.name();
        this.submittedBy = submittedBy;
        this.submittedAt = submittedAt;
    }

    @PrePersist
    void prePersist() {
        this.createdAt = Instant.now(Clock.systemUTC());
    }

    public Long getId() {
        return id;
    }

    public Long getTemplateId() {
        return templateId;
    }

    public void setTemplateId(Long templateId) {
        this.templateId = templateId;
    }

    public String getDocType() {
        return docType;
    }

    public void setDocType(String docType) {
        this.docType = docType;
    }

    public Long getDocId() {
        return docId;
    }

    public void setDocId(Long docId) {
        this.docId = docId;
    }

    public String getDocNo() {
        return docNo;
    }

    public void setDocNo(String docNo) {
        this.docNo = docNo;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public Long getCurrentNodeId() {
        return currentNodeId;
    }

    public void setCurrentNodeId(Long currentNodeId) {
        this.currentNodeId = currentNodeId;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getSubmittedBy() {
        return submittedBy;
    }

    public void setSubmittedBy(String submittedBy) {
        this.submittedBy = submittedBy;
    }

    public Instant getSubmittedAt() {
        return submittedAt;
    }

    public void setSubmittedAt(Instant submittedAt) {
        this.submittedAt = submittedAt;
    }

    public Instant getFinishedAt() {
        return finishedAt;
    }

    public void setFinishedAt(Instant finishedAt) {
        this.finishedAt = finishedAt;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    /**
     * Returns the parsed instance status; unknown values degrade to
     * {@link ApprovalStatus#PENDING}.
     */
    public ApprovalStatus resolvedStatus() {
        ApprovalStatus parsed = ApprovalStatus.parse(status);
        return parsed == null ? ApprovalStatus.PENDING : parsed;
    }

    /**
     * Moves the instance into a terminal state and clears the pending node.
     */
    public void finish(ApprovalStatus terminalStatus, Instant finishedAt) {
        this.status = terminalStatus.name();
        this.finishedAt = finishedAt;
        this.currentNodeId = null;
    }
}
