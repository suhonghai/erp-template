package com.iflytek.skillhub.infra.jpa;

import com.iflytek.skillhub.domain.approval.SysApprovalTemplate;
import com.iflytek.skillhub.domain.approval.SysApprovalTemplateRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;
import org.springframework.util.StringUtils;

/**
 * JPA-backed approval template repository with specification-based admin filtering.
 */
@Repository
public interface SysApprovalTemplateJpaRepository extends JpaRepository<SysApprovalTemplate, Long>,
        JpaSpecificationExecutor<SysApprovalTemplate>, SysApprovalTemplateRepository {

    @Override
    default Page<SysApprovalTemplate> search(String docType, String status, Pageable pageable) {
        Specification<SysApprovalTemplate> specification = Specification.where(null);
        if (StringUtils.hasText(docType)) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("docType"), docType.trim()));
        }
        if (StringUtils.hasText(status)) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("status"), status.trim()));
        }
        return findAll(specification, pageable);
    }
}
