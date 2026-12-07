package com.suesea.erp.infra.jpa;

import com.suesea.erp.domain.approval.SysApprovalRecord;
import com.suesea.erp.domain.approval.SysApprovalRecordRepository;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

/**
 * JPA-backed approval record repository.
 */
@Repository
public interface SysApprovalRecordJpaRepository extends JpaRepository<SysApprovalRecord, Long>,
        SysApprovalRecordRepository {
}
