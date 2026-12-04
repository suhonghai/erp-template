package com.iflytek.skillhub.domain.approval;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Collection;
import java.util.Optional;

/**
 * Domain repository port for approval instances (one flow run per document).
 */
public interface SysApprovalInstanceRepository {

    Optional<SysApprovalInstance> findById(Long id);

    /**
     * Lists instances filtered by document type and status.
     */
    Page<SysApprovalInstance> search(String docType, String status, Pageable pageable);

    /**
     * Lists the still running instances whose current node is one of the
     * given node identifiers. Used to build the "my tasks" inbox.
     */
    Page<SysApprovalInstance> searchPendingByCurrentNodeIdIn(Collection<Long> nodeIds, Pageable pageable);

    /**
     * Whether the document already has a running instance.
     *
     * <p>Used to reject duplicate submissions — two pending instances for the
     * same document would run the approval twice and apply the outcome twice.
     */
    boolean existsByDocTypeAndDocIdAndStatus(String docType, Long docId, String status);

    /**
     * Counts the instances that reference a template; used to guard deletes.
     */
    long countByTemplateId(Long templateId);

    /**
     * Persists an instance.
     *
     * <p>★ 返回类型必须是 {@code SysApprovalInstance}，原因同
     * {@link SysApprovalTemplateRepository#save(SysApprovalTemplate)}。
     */
    SysApprovalInstance save(SysApprovalInstance instance);
}
