package com.iflytek.skillhub.infra.jpa;

import com.iflytek.skillhub.domain.approval.SysApprovalInstance;
import com.iflytek.skillhub.domain.approval.SysApprovalInstanceRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.util.StringUtils;

import java.util.Collection;

/**
 * JPA-backed approval instance repository.
 */
@Repository
public interface SysApprovalInstanceJpaRepository extends JpaRepository<SysApprovalInstance, Long>,
        JpaSpecificationExecutor<SysApprovalInstance>, SysApprovalInstanceRepository {

    @Override
    default Page<SysApprovalInstance> search(String docType, String status, Pageable pageable) {
        Specification<SysApprovalInstance> specification = Specification.where(null);
        if (StringUtils.hasText(docType)) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("docType"), docType.trim()));
        }
        if (StringUtils.hasText(status)) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("status"), status.trim()));
        }
        return findAll(specification, pageable);
    }

    /**
     * ★ 空集合在 PostgreSQL 上会生成非法的 {@code IN ()}，调用方必须先判空。
     */
    @Override
    @Query("select i from SysApprovalInstance i "
            + "where i.status = 'PENDING' and i.currentNodeId in :nodeIds")
    Page<SysApprovalInstance> searchPendingByCurrentNodeIdIn(@Param("nodeIds") Collection<Long> nodeIds,
                                                             Pageable pageable);
}
