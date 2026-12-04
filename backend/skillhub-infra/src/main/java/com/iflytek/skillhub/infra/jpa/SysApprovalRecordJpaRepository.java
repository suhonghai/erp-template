package com.iflytek.skillhub.infra.jpa;

import com.iflytek.skillhub.domain.approval.SysApprovalRecord;
import com.iflytek.skillhub.domain.approval.SysApprovalRecordRepository;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

/**
 * JPA-backed approval record repository.
 */
@Repository
public interface SysApprovalRecordJpaRepository extends JpaRepository<SysApprovalRecord, Long>,
        SysApprovalRecordRepository {
}
