package com.iflytek.skillhub.domain.document;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import java.time.Clock;
import java.time.Instant;

/**
 * Numbering rule for one document type.
 *
 * <p>The generated number is {@code prefix + datePart + sequence}, for example
 * {@code PO202612040001}. {@code lastPeriod} remembers the reset bucket the
 * current counter belongs to ({@code 20261204} for a daily rule,
 * {@code 202612} for a monthly rule) so that the counter can be restarted
 * exactly once per period.
 */
@Entity
@Table(name = "sys_document_sequence")
public class SysDocumentSequence {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "doc_type", nullable = false, length = 64, unique = true)
    private String docType;

    @Column(nullable = false, length = 16)
    private String prefix;

    @Column(name = "date_format", nullable = false, length = 16)
    private String dateFormat = "yyyyMMdd";

    @Column(name = "seq_length", nullable = false)
    private int seqLength = 4;

    @Enumerated(EnumType.STRING)
    @Column(name = "reset_cycle", nullable = false, length = 16)
    private SysSequenceResetCycle resetCycle = SysSequenceResetCycle.DAY;

    @Column(name = "current_seq", nullable = false)
    private long currentSeq;

    @Column(name = "last_period", length = 16)
    private String lastPeriod;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected SysDocumentSequence() {
    }

    public SysDocumentSequence(String docType,
                               String prefix,
                               String dateFormat,
                               int seqLength,
                               SysSequenceResetCycle resetCycle) {
        this.docType = docType;
        this.prefix = prefix;
        this.dateFormat = dateFormat;
        this.seqLength = seqLength;
        this.resetCycle = resetCycle;
    }

    @PrePersist
    void prePersist() {
        Instant now = Instant.now(Clock.systemUTC());
        if (this.createdAt == null) {
            this.createdAt = now;
        }
        if (this.updatedAt == null) {
            this.updatedAt = this.createdAt;
        }
    }

    @PreUpdate
    void preUpdate() {
        if (this.updatedAt == null) {
            this.updatedAt = Instant.now(Clock.systemUTC());
        }
    }

    public Long getId() {
        return id;
    }

    public String getDocType() {
        return docType;
    }

    public void setDocType(String docType) {
        this.docType = docType;
    }

    public String getPrefix() {
        return prefix;
    }

    public void setPrefix(String prefix) {
        this.prefix = prefix;
    }

    public String getDateFormat() {
        return dateFormat;
    }

    public void setDateFormat(String dateFormat) {
        this.dateFormat = dateFormat;
    }

    public int getSeqLength() {
        return seqLength;
    }

    public void setSeqLength(int seqLength) {
        this.seqLength = seqLength;
    }

    public SysSequenceResetCycle getResetCycle() {
        return resetCycle;
    }

    public void setResetCycle(SysSequenceResetCycle resetCycle) {
        this.resetCycle = resetCycle;
    }

    public long getCurrentSeq() {
        return currentSeq;
    }

    public void setCurrentSeq(long currentSeq) {
        this.currentSeq = currentSeq;
    }

    public String getLastPeriod() {
        return lastPeriod;
    }

    public void setLastPeriod(String lastPeriod) {
        this.lastPeriod = lastPeriod;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }
}
