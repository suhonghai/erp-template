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
 * A single step of an approval template.
 *
 * <p>Nodes are ordered by {@code nodeOrder} (starting at 1) and chained
 * serially. The approver of a node is not a user but a <em>role</em>: any
 * user holding {@code approverRole} may act on the node.
 */
@Entity
@Table(name = "sys_approval_node")
public class SysApprovalNode {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "template_id", nullable = false)
    private Long templateId;

    @Column(name = "node_name", nullable = false, length = 64)
    private String nodeName;

    @Column(name = "node_order", nullable = false)
    private Integer nodeOrder;

    @Column(name = "approver_role", nullable = false, length = 64)
    private String approverRole;

    @Column(name = "node_type", nullable = false, length = 16)
    private String nodeType = ApprovalNodeType.APPROVAL.name();

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected SysApprovalNode() {
    }

    public SysApprovalNode(Long templateId,
                            String nodeName,
                            Integer nodeOrder,
                            String approverRole,
                            String nodeType) {
        this.templateId = templateId;
        this.nodeName = nodeName;
        this.nodeOrder = nodeOrder;
        this.approverRole = approverRole;
        this.nodeType = nodeType == null || nodeType.isBlank()
                ? ApprovalNodeType.APPROVAL.name()
                : nodeType;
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

    public String getNodeName() {
        return nodeName;
    }

    public void setNodeName(String nodeName) {
        this.nodeName = nodeName;
    }

    public Integer getNodeOrder() {
        return nodeOrder;
    }

    public void setNodeOrder(Integer nodeOrder) {
        this.nodeOrder = nodeOrder;
    }

    public String getApproverRole() {
        return approverRole;
    }

    public void setApproverRole(String approverRole) {
        this.approverRole = approverRole;
    }

    public String getNodeType() {
        return nodeType;
    }

    public void setNodeType(String nodeType) {
        this.nodeType = nodeType;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    /**
     * Returns the parsed node type; unknown values degrade to
     * {@link ApprovalNodeType#APPROVAL}.
     */
    public ApprovalNodeType resolvedNodeType() {
        return ApprovalNodeType.parse(nodeType);
    }
}
