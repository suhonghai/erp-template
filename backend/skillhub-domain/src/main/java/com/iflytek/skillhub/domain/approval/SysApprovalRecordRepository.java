package com.iflytek.skillhub.domain.approval;

import java.util.List;

/**
 * Domain repository port for the immutable approval audit trail.
 */
public interface SysApprovalRecordRepository {

    /**
     * Returns the full history of one instance, oldest action first.
     */
    List<SysApprovalRecord> findByInstanceIdOrderByActedAtAsc(Long instanceId);

    /**
     * Persists a record.
     *
     * <p>★ 返回类型必须是 {@code SysApprovalRecord}，原因同
     * {@link SysApprovalTemplateRepository#save(SysApprovalTemplate)}。
     */
    SysApprovalRecord save(SysApprovalRecord record);
}
