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
 * Immutable audit record of one action taken on an approval instance.
 *
 * <p>Submitting, approving, rejecting and cancelling each append one row, so
 * the record table is the complete history of a flow.
 */
@Entity
@Table(name = "sys_approval_record")
public class SysApprovalRecord {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "instance_id", nullable = false)
    private Long instanceId;

    @Column(name = "node_id")
    private Long nodeId;

    @Column(name = "node_name", length = 64)
    private String nodeName;

    @Column(name = "approver_id", length = 64)
    private String approverId;

    @Column(name = "approver_name", length = 64)
    private String approverName;

    @Column(nullable = false, length = 32)
    private String action;

    @Column(length = 512)
    private String comment;

    @Column(name = "acted_at", nullable = false)
    private Instant actedAt;

    protected SysApprovalRecord() {
    }

    public SysApprovalRecord(Long instanceId,
                              Long nodeId,
                              String nodeName,
                              String approverId,
                              String approverName,
                              String action,
                              String comment,
                              Instant actedAt) {
        this.instanceId = instanceId;
        this.nodeId = nodeId;
        this.nodeName = nodeName;
        this.approverId = approverId;
        this.approverName = approverName;
        this.action = action;
        this.comment = comment;
        this.actedAt = actedAt;
    }

    @PrePersist
    void prePersist() {
        if (this.actedAt == null) {
            this.actedAt = Instant.now(Clock.systemUTC());
        }
    }

    public Long getId() {
        return id;
    }

    public Long getInstanceId() {
        return instanceId;
    }

    public Long getNodeId() {
        return nodeId;
    }

    public String getNodeName() {
        return nodeName;
    }

    public String getApproverId() {
        return approverId;
    }

    public String getApproverName() {
        return approverName;
    }

    public String getAction() {
        return action;
    }

    public String getComment() {
        return comment;
    }

    public Instant getActedAt() {
        return actedAt;
    }
}
